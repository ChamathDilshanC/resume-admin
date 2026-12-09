import Handlebars from "handlebars";
import { isDeclarationHidden, type ResumeData } from "./types";

// Keep in sync with the helpers registered in resume-core/generate-pdf.js so
// the admin preview renders identically to the generated PDF.

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatDateString(value: unknown): string {
  const trimmed = String(value || "").trim();
  const fullDate = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (fullDate) {
    const monthIndex = Number(fullDate[2]) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      return `${MONTH_NAMES[monthIndex]} ${fullDate[1]}`;
    }
  }
  const monthYear = trimmed.match(/^(\d{4})-(\d{1,2})$/);
  if (monthYear) {
    const monthIndex = Number(monthYear[2]) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      return `${MONTH_NAMES[monthIndex]} ${monthYear[1]}`;
    }
  }
  return trimmed;
}

Handlebars.registerHelper("joinList", function (list: unknown) {
  if (!Array.isArray(list)) return "";
  return list.join(", ");
});

// Keep in sync with "techList" in resume-core/generate-pdf.js.
Handlebars.registerHelper("techList", function (list: unknown) {
  if (!Array.isArray(list)) return "";
  const items = list.map((item) => String(item).trim()).filter(Boolean);
  return items.length > 10 ? `${items.slice(0, 10).join(", ")}, etc.` : items.join(", ");
});

Handlebars.registerHelper("dateRange", function (startDate: unknown, endDate: unknown) {
  const start = formatDateString(startDate);
  const end = formatDateString(endDate);
  if (!start && !end) return "";
  if (start && end) return `${start} - ${end}`;
  return start || end;
});

Handlebars.registerHelper("stripProtocol", function (url: unknown) {
  return String(url || "").replace(/^https?:\/\//i, "").replace(/\/$/, "");
});

const ATS_TEXT_CORRECTIONS: Record<string, string> = {
  Teraform: "Terraform",
  Superbase: "Supabase",
  projekts: "projects",
};

Handlebars.registerHelper("atsText", function (value: unknown) {
  let text = String(value || "");
  for (const [incorrect, corrected] of Object.entries(ATS_TEXT_CORRECTIONS)) {
    text = text.replace(new RegExp(`\\b${incorrect}\\b`, "gi"), corrected);
  }
  return text;
});

// Keep in sync with "projectTitle" in resume-core/generate-pdf.js: repository
// slugs ("AutoML-Lab-Automated-Model-Training-Pipeline", "Main-DocMind-AI")
// print as words, without a leading or trailing "Main" marker.
Handlebars.registerHelper("projectTitle", function (value: unknown) {
  const raw = String(value || "").trim();
  if (!/^[\w.]+([-_][\w.]+)+$/.test(raw)) return raw;
  const words = raw.split(/[-_]+/).filter(Boolean);
  while (words.length > 1 && /^main$/i.test(words[0])) words.shift();
  while (words.length > 1 && /^main$/i.test(words[words.length - 1])) words.pop();
  return words.join(" ");
});

// ATS wants "City, Country" spelled out, but resume.json stores ISO codes.
const COUNTRY_NAMES: Record<string, string> = {
  LK: "Sri Lanka",
  US: "United States",
  GB: "United Kingdom",
  IN: "India",
  AU: "Australia",
  CA: "Canada",
  DE: "Germany",
  SG: "Singapore",
};

Handlebars.registerHelper("countryName", function (code: unknown) {
  const raw = String(code || "");
  return COUNTRY_NAMES[raw.toUpperCase()] || raw;
});

Handlebars.registerHelper("gt", function (a: unknown, b: unknown) {
  return Number(a) > Number(b);
});

// Inline SVG icon set (sourced from react-icons: Feather for the outline
// glyphs, Font Awesome brand marks for LinkedIn/GitHub) for templates that
// render icon-labeled contact rows. Falls back to a globe for any profile
// network without a dedicated icon (e.g. a future Twitter/X profile).
const ICONS: Record<string, string> = {
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
  globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>',
  linkedin: '<svg viewBox="0 0 448 512" fill="#0A66C2"><path d="M416 32H31.9C14.3 32 0 46.5 0 64.3v383.4C0 465.5 14.3 480 31.9 480H416c17.6 0 32-14.5 32-32.3V64.3c0-17.8-14.4-32.3-32-32.3zM135.4 416H69V202.2h66.5V416zm-33.2-243c-21.3 0-38.5-17.3-38.5-38.5S80.9 96 102.2 96c21.2 0 38.5 17.3 38.5 38.5 0 21.3-17.2 38.5-38.5 38.5zm282.1 243h-66.4V312c0-24.8-.5-56.7-34.5-56.7-34.6 0-39.9 27-39.9 54.9V416h-66.4V202.2h63.7v29.2h.9c8.9-16.8 30.6-34.5 62.9-34.5 67.2 0 79.7 44.3 79.7 101.9V416z"/></svg>',
  github: '<svg viewBox="0 0 496 512" fill="#181717"><path d="M165.9 397.4c0 2-2.3 3.6-5.2 3.6-3.3.3-5.6-1.3-5.6-3.6 0-2 2.3-3.6 5.2-3.6 3-.3 5.6 1.3 5.6 3.6zm-31.1-4.5c-.7 2 1.3 4.3 4.3 4.9 2.6 1 5.6 0 6.2-2s-1.3-4.3-4.3-5.2c-2.6-.7-5.5.3-6.2 2.3zm44.2-1.7c-2.9.7-4.9 2.6-4.6 4.9.3 2 2.9 3.3 5.9 2.6 2.9-.7 4.9-2.6 4.6-4.6-.3-1.9-3-3.2-5.9-2.9zM244.8 8C106.1 8 0 113.3 0 252c0 110.9 69.8 205.8 169.5 239.2 12.8 2.3 17.3-5.6 17.3-12.1 0-6.2-.3-40.4-.3-61.4 0 0-70 15-84.7-29.8 0 0-11.4-29.1-27.8-36.6 0 0-22.9-15.7 1.6-15.4 0 0 24.9 2 38.6 25.8 21.9 38.6 58.6 27.5 72.9 20.9 2.3-16 8.8-27.1 16-33.7-55.9-6.2-112.3-14.3-112.3-110.5 0-27.5 7.6-41.3 23.6-58.9-2.6-6.5-11.1-33.3 2.6-67.9 20.9-6.5 69 27 69 27 20-5.6 41.5-8.5 62.8-8.5s42.8 2.9 62.8 8.5c0 0 48.1-33.6 69-27 13.7 34.7 5.2 61.4 2.6 67.9 16 17.7 25.8 31.5 25.8 58.9 0 96.5-58.9 104.2-114.8 110.5 9.2 7.9 17 22.9 17 46.4 0 33.7-.3 75.4-.3 83.6 0 6.5 4.6 14.4 17.3 12.1C428.2 457.8 496 362.9 496 252 496 113.3 383.5 8 244.8 8zM97.2 352.9c-1.3 1-1 3.3.7 5.2 1.6 1.6 3.9 2.3 5.2 1 1.3-1 1-3.3-.7-5.2-1.6-1.6-3.9-2.3-5.2-1zm-10.8-8.1c-.7 1.3.3 2.9 2.3 3.9 1.6 1 3.6.7 4.3-.7.7-1.3-.3-2.9-2.3-3.9-2-.6-3.6-.3-4.3.7zm32.4 35.6c-1.6 1.3-1 4.3 1.3 6.2 2.3 2.3 5.2 2.6 6.5 1 1.3-1.3.7-4.3-1.3-6.2-2.2-2.3-5.2-2.6-6.5-1zm-11.4-14.7c-1.6 1-1.6 3.6 0 5.9 1.6 2.3 4.3 3.3 5.6 2.3 1.6-1.3 1.6-3.9 0-6.2-1.4-2.3-4-3.3-5.6-2z"/></svg>',
};

Handlebars.registerHelper("icon", function (name: unknown) {
  const key = String(name || "").trim().toLowerCase();
  return new Handlebars.SafeString(ICONS[key] || ICONS.globe);
});

export function renderTemplatePreview(
  templateHtml: string,
  stylesCss: string,
  data: ResumeData
): string {
  const template = Handlebars.compile(templateHtml);
  const includedProjects = data.projects?.filter((project) => project.includeInResume !== false) || [];
  const isSignalAts = templateHtml.includes('class="signal-ats"');
  const optimizedData = isSignalAts
    ? {
        ...data,
        projects: includedProjects.slice(0, 3).map((project) => ({
          ...project,
          description: "",
          highlights: (project.highlights || []).slice(0, 2),
          technologies: (project.technologies || []).slice(0, 10),
        })),
        references: [],
      }
    : { ...data, projects: includedProjects };
  optimizedData.basics = { ...data.basics, hideDeclaration: isDeclarationHidden(data.basics) };
  optimizedData.education = (data.education || []).map((edu) => ({
    ...edu,
    results: (edu.results || [])
      .map((row) => ({ subject: row.subject.trim(), grade: row.grade.trim() }))
      .filter((row) => row.subject),
  }));
  return template(optimizedData).replace(
    /<!--\s*INLINE_STYLES\s*-->/,
    () => `<style>${stylesCss}</style>`
  );
}
