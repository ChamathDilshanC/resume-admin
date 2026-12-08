"use client";

import { Field, Button, IconButton, SectionHeader } from "@/components/FormControls";
import { ItemGrid } from "@/components/ItemGrid";
import { AcademicCapIcon, PlusIcon, TrashIcon } from "@/components/icons";
import type { EducationItem, SubjectResult } from "@/lib/types";

const EMPTY_EDUCATION: EducationItem = {
  institution: "",
  url: "",
  area: "",
  studyType: "",
  startDate: "",
  endDate: "",
  score: "",
  courses: [],
  results: [],
};

function SubjectResultsEditor({
  results,
  onChange,
}: {
  results: SubjectResult[];
  onChange: (results: SubjectResult[]) => void;
}) {
  function updateRow(i: number, patch: Partial<SubjectResult>) {
    const next = [...results];
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }

  return (
    <div className="sm:col-span-2">
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-gray-600">Subject results (optional)</span>
        <Button variant="secondary" onClick={() => onChange([...results, { subject: "", grade: "" }])}>
          <span className="inline-flex items-center gap-1.5">
            <PlusIcon className="h-3.5 w-3.5" /> Add subject
          </span>
        </Button>
      </div>
      {results.length === 0 ? (
        <p className="text-xs text-gray-400">
          For exams such as GCE A/L or O/L, add each subject with its grade. They print as
          &ldquo;Results: Accounting (B), Economics (C)&rdquo;.
        </p>
      ) : (
        <div className="space-y-2">
          {results.map((row, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <Field
                  label={i === 0 ? "Subject" : ""}
                  value={row.subject}
                  onChange={(v) => updateRow(i, { subject: v })}
                  placeholder="e.g. Accounting"
                />
              </div>
              <div className="w-24">
                <Field
                  label={i === 0 ? "Grade" : ""}
                  value={row.grade}
                  onChange={(v) => updateRow(i, { grade: v })}
                  placeholder="e.g. B"
                />
              </div>
              <IconButton variant="danger" onClick={() => onChange(results.filter((_, idx) => idx !== i))}>
                <TrashIcon className="h-4 w-4" />
              </IconButton>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function EducationSection({
  items,
  onChange,
}: {
  items: EducationItem[];
  onChange: (items: EducationItem[]) => void;
}) {
  function update(i: number, patch: Partial<EducationItem>) {
    const next = [...items];
    next[i] = { ...next[i], ...patch };
    onChange(next);
  }

  return (
    <div>
      <SectionHeader
        icon={AcademicCapIcon}
        color="sky"
        title="Education"
        action={
          <Button variant="secondary" onClick={() => onChange([{ ...EMPTY_EDUCATION }, ...items])}>
            + Add education
          </Button>
        }
      />
      <ItemGrid
        items={items}
        icon={AcademicCapIcon}
        color="sky"
        getTitle={(item) => item.institution}
        getSubtitle={(item) => [item.studyType, item.area].filter(Boolean).join(" — ")}
        onRemove={(i) => onChange(items.filter((_, idx) => idx !== i))}
        renderDetail={(item, i) => (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label="Institution"
              value={item.institution}
              onChange={(v) => update(i, { institution: v })}
            />
            <Field
              label="Study Type"
              value={item.studyType}
              onChange={(v) => update(i, { studyType: v })}
              placeholder="e.g. GCE Advanced Level"
            />
            <Field
              label="Area / stream"
              value={item.area}
              onChange={(v) => update(i, { area: v })}
              placeholder="e.g. Commerce"
            />
            <Field label="Start Date" value={item.startDate} onChange={(v) => update(i, { startDate: v })} />
            <Field label="End Date" value={item.endDate} onChange={(v) => update(i, { endDate: v })} />
            <SubjectResultsEditor
              results={item.results || []}
              onChange={(results) => update(i, { results })}
            />
          </div>
        )}
      />
    </div>
  );
}
