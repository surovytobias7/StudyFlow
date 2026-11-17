import type { Material } from "./domain.js";
import { scopedMaterial, type StudyScope } from "./document-context.js";

// Stable file numbers follow the insertion order in SourceMaterials. The original
// files stay intact; these labels only identify excerpts sent to the tutor.
export const sourceMarker =
  /(?=\[(?:(?:File \d+: )?(?:Page|Slide) \d+|File \d+)\])/;
export const sourceLabel = /\[((?:File \d+: )?(?:Page|Slide) \d+|File \d+)\]/g;

export function studyMaterials(
  materials: Material[],
  scope: StudyScope = { instructions: "" },
  references?: string[],
): Material[] {
  const multiple = materials.length > 1;
  return materials.flatMap((original, index) => {
    const file = `File ${index + 1}`;
    const paginated = /\[(?:Page|Slide) \d+\]/.test(original.text);
    // A companion code/text file has no page range; keep it alongside the
    // selected pages of the presentation or PDF.
    const scoped = paginated ? scopedMaterial(original, scope) : original;
    const text = multiple
      ? scoped.text.replace(/\[((?:Page|Slide) \d+)\]/g, `[${file}: $1]`)
      : scoped.text;
    const labelled = multiple || !paginated ? `[${file}]\n${text}` : text;
    if (!references?.length) return [{ ...scoped, text: labelled }];
    const refs = new Set(references);
    const includeWholeFile = refs.has(file);
    const selected = labelled
      .split(sourceMarker)
      .filter((section) => {
        const label = [...section.matchAll(sourceLabel)][0]?.[1];
        return (
          includeWholeFile ||
          (label &&
            (refs.has(label) ||
              (index === 0 && refs.has(label.replace(/^File 1: /, "")))))
        );
      })
      .join("\n");
    return selected.trim() ? [{ ...scoped, text: selected }] : [];
  });
}

export function materialList(value: Material | Material[]): Material[] {
  const materials = Array.isArray(value) ? value : [value];
  if (!materials.length || materials.length > 2)
    throw new Error("Choose one or two files for the same learning session.");
  return materials;
}
