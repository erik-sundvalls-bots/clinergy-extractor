import { assert, assertEquals } from "@std/assert";
import { fromFileUrl, join } from "@std/path";
import { buildKnowledge, DUMP_FILES } from "../src/knowledge.ts";
import { writeOutput } from "../src/write.ts";
import { parse } from "@std/yaml";

const FIX = fromFileUrl(new URL("./fixtures/", import.meta.url));

async function fixtureKnowledge() {
  const dumps: Record<string, string> = {};
  for (const f of DUMP_FILES) dumps[f] = await Deno.readTextFile(join(FIX, "dumps", f));
  const inis: Record<string, string> = {};
  for await (const e of Deno.readDir(join(FIX, "ini"))) {
    inis[e.name] = await Deno.readTextFile(join(FIX, "ini", e.name));
  }
  return buildKnowledge(dumps, inis);
}

Deno.test("generic-topics.yaml lists incomplete topics without a form, and location sublocations", async () => {
  const k = await fixtureKnowledge();
  const out = await Deno.makeTempDir();
  try {
    await writeOutput(k, out, { source: "fixture", sha256: "0".repeat(64), extractedAt: "2026-01-01" });
    const generic = parse(await Deno.readTextFile(join(out, "generic-topics.yaml"))) as Record<
      string,
      Record<string, unknown>
    >;
    const concepts = parse(await Deno.readTextFile(join(out, "concepts.yaml"))) as Record<
      string,
      Record<string, unknown>
    >;
    for (const [name, e] of Object.entries(concepts)) {
      const incomplete = typeof e.category === "string" && /^incomplete\s+/i.test(e.category);
      assertEquals(name in generic, incomplete, name);
      if (incomplete) assertEquals(e.form, null);
    }
    for (const g of Object.values(generic)) {
      for (
        const key of [
          "firstLayer",
          "moreLayer",
          "associatedSymptomsAndSigns",
          "diagnoses",
          "examinations",
          "associatedSigns",
        ]
      ) {
        assert(key in g, key);
      }
    }
    const subs = parse(await Deno.readTextFile(join(out, "location-sublocations.yaml"))) as Record<string, string[]>;
    for (const [name, e] of Object.entries(concepts)) {
      const values = (e.sublocations as { values?: string[] } | null)?.values ?? [];
      assertEquals(name in subs, values.length > 0, name);
      if (values.length) assertEquals(subs[name], values);
    }
    const readme = await Deno.readTextFile(join(out, "README.md"));
    assert(readme.includes("generic-topics.yaml"));
    assert(readme.includes("## Generic topics at a body site"));
  } finally {
    await Deno.remove(out, { recursive: true });
  }
});
