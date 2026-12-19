import { readFileSync } from "node:fs";
import { parse, reconcile } from "../src/lib/portable";
import { compile, corpus } from "../src/lib/transfer";
const json = (name: string) =>
  JSON.parse(readFileSync("public/bundle/library/" + name + ".json", "utf8"));
const w = parse(
  readFileSync("research/ipa-workspace-research-upgraded.json", "utf8"),
);
const results = await reconcile(w, corpus(json("documents"), json("passages")));
const e = w.entries.find(
  (x) => x.id === "research-ireland-child-inclusion-seed",
)!;
const clips = results.get(e.id)!.filter((x) => x.clip.id.startsWith("IRL-C"));
if (clips.length !== 8 || clips.some((x) => !x.passageId))
  throw Error("Incomplete evidence");
console.log(compile(e, clips).prompt);
