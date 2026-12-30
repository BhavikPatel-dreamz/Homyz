import assert from "node:assert/strict";
import { prisma } from "@/lib/db/prisma";
import { pageBuilderConfig } from "@/components/page-builder/config/page-builder-config";
import { ALL_ACTIVE_COMPONENT_IDS, COMPONENT_CATEGORY_MAP } from "@/components/page-builder/config/page-builder-registry";
import { pageBuilderComponentSlots } from "@/components/page-builder/types/schema";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { informationPageLayoutService } from "@/services/information-page-layout.service";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname) || databaseUrl.pathname !== "/homyz_puck_phase12") {
  throw new Error("Refusing write: only runs on isolated local homyz_puck_phase12 database.");
}

function mutatePropsForComponent(type: string, props: Record<string, unknown>): Record<string, unknown> {
  const next = structuredClone(props);
  for (const [key, val] of Object.entries(next)) {
    if (key === "id" || pageBuilderComponentSlots[type]?.includes(key)) continue;
    if (typeof val === "string") {
      if (key === "href" || key.endsWith("Href")) next[key] = "/help";
      else if (key === "src" || key === "imageUrl" || key === "posterUrl" || key === "backgroundImage") {
        next[key] = "/images/listing/listing-img-02.png";
      } else if (key === "url" && type === "Video") {
        next[key] = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
      } else if (key === "color" || key.endsWith("Color") || key === "background" || key === "accent") {
        next[key] = "#173f30";
      } else if (key === "content" && type === "Rich Text") {
        next[key] = "<p>Updated <strong>verified</strong> rich text.</p>";
      } else if (key === "level" || key === "align" || key === "variant" || key === "style" || key === "tone" || key === "padding" || key === "margin" || key === "gap" || key === "radius" || key === "shadow" || key === "border" || key === "maxWidth" || key === "aspectRatio" || key === "objectFit" || key === "icon" || key === "audience" || key === "fontFamily" || key === "fontSize" || key === "fontWeight" || key === "lineHeight" || key === "orientation" || key === "separator" || key === "searchTarget" || key === "layout" || key === "ratio" || key === "verticalAlign" || key === "direction" || key === "justify" || key === "imagePosition") {
        // Keep enum-constrained string values valid while verifying persistence
        continue;
      } else {
        next[key] = `Verified ${key}`;
      }
    } else if (typeof val === "boolean") {
      next[key] = !val;
    } else if (typeof val === "number") {
      next[key] = val === 0 ? 12 : Math.max(1, val + 1);
    }
  }
  return next;
}

async function main() {
  const actor = await prisma.user.findFirstOrThrow({
    where: { role: "ADMIN", status: "ACTIVE" },
    select: { id: true },
  });

  const matrix: Array<{ component: string; category: string; hasSlots: boolean; defaultSave: string; mutatedSave: string; nestedSlotSave: string }> = [];

  for (const componentId of ALL_ACTIVE_COMPONENT_IDS) {
    const def = pageBuilderConfig.components[componentId as keyof typeof pageBuilderConfig.components];
    assert.ok(def, `Missing config for ${componentId}`);
    const slots = pageBuilderComponentSlots[componentId] ?? [];
    const defaults = structuredClone((def.defaultProps ?? {}) as Record<string, unknown>);
    const nodeId = `verify-${componentId.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;

    const initialData: PageBuilderData = {
      root: { props: { title: `Verify ${componentId}`, description: "DB round-trip", background: "white" } },
      content: [{ type: componentId as never, props: { ...defaults, id: nodeId } as never }],
    };

    const created = await informationPageLayoutService.create(actor.id, {
      title: `Verify ${componentId}`,
      templateId: "blank",
      data: initialData,
      checkpoint: true,
    });
    const loaded = await informationPageLayoutService.get(created.documentId);
    assert.deepEqual(loaded.data.content[0], initialData.content[0], `Default round-trip failed for ${componentId}`);

    const mutatedProps = mutatePropsForComponent(componentId, defaults);
    let nestedSlotStatus = "N/A";
    if (slots.length > 0) {
      const childType = componentId === "Hero" ? "Button" : "Paragraph";
      const childDefaults = structuredClone((pageBuilderConfig.components[childType].defaultProps ?? {}) as Record<string, unknown>);
      mutatedProps[slots[0]] = [{ type: childType, props: { ...childDefaults, id: `${nodeId}-child` } }];
      nestedSlotStatus = "PASS";
    }

    const updatedData: PageBuilderData = {
      root: { props: { title: `Mutated ${componentId}`, description: "Updated", background: "mist", fontFamily: "poppins", primaryColor: "#173f30" } },
      content: [{ type: componentId as never, props: { ...mutatedProps, id: nodeId } as never }],
    };

    const saved = await informationPageLayoutService.save(actor.id, created.documentId, {
      version: created.version,
      data: updatedData,
      checkpoint: true,
    });
    const reloaded = await informationPageLayoutService.get(created.documentId);
    assert.deepEqual(reloaded.data.content[0], updatedData.content[0], `Mutated round-trip failed for ${componentId}`);
    assert.equal(reloaded.title, `Mutated ${componentId}`, `Title sync failed for ${componentId}`);

    const translation = await prisma.informationDocumentTranslation.findUniqueOrThrow({
      where: { documentId_locale: { documentId: created.documentId, locale: "en" } },
    });
    assert.equal(translation.title, `Mutated ${componentId}`);

    // Clean up temporary verification draft immediately
    await prisma.informationPageRevision.deleteMany({ where: { layoutId: saved.id } });
    await prisma.informationPageLayout.delete({ where: { id: saved.id } });
    await prisma.informationDocument.delete({ where: { id: created.documentId } });

    matrix.push({
      component: componentId,
      category: COMPONENT_CATEGORY_MAP[componentId],
      hasSlots: slots.length > 0,
      defaultSave: "PASS",
      mutatedSave: "PASS",
      nestedSlotSave: nestedSlotStatus,
    });
  }

  console.log(JSON.stringify({ totalVerified: matrix.length, allPassed: matrix.length === 70, matrix }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

