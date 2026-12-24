// The three workflows on GitHub cannot run here, so this reads them for the slips that would hurt most.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8").replace(/\r/g, "");
const flow = (name) => read(`.github/workflows/${name}.yml`);
const FLOWS = ["check", "issue-to-pr", "publish"];
/** The shell commands of a workflow: what stands on a "run:" line, or indented under it. */
const commands = (text) => [...text.matchAll(/^( *)(?:- )?run: (?:\|\n((?:\1 .*\n|\n)+)|(.*))/gm)].map((m) => m[2] ?? m[3]).join("\n");

test("workflows: no word of a stranger becomes part of a command", () => {
  for (const f of FLOWS) {
    assert.ok(commands(flow(f)).length > 20, `${f}: no commands found`);
    assert.doesNotMatch(commands(flow(f)), /\$\{\{/, `${f}: a command takes its values from "env:" only`);
  }
});

test("workflows: every action is named by the commit of a release", () => {
  for (const f of FLOWS) for (const [, action] of flow(f).matchAll(/uses: (.*)/g)) assert.match(action, /^actions\/[a-z-]+@[0-9a-f]{40} # v\d/, `${f}: ${action}`);
});

test("workflows: the label, the forms and the scripts they name are there", () => {
  assert.match(flow("issue-to-pr"), /if: github\.event\.label\.name == 'approved'/);
  const { scripts } = JSON.parse(read("package.json"));
  for (const f of FLOWS) {
    for (const [, name] of commands(flow(f)).matchAll(/npm run (?:--silent )?([a-z:]+)/g)) assert.ok(name in scripts, `${f}: npm run ${name}`);
    for (const [, file] of commands(flow(f)).matchAll(/node (scripts\/[a-z-]+\.mjs)/g)) assert.ok(read(file));
  }
});

test("workflows: what a pull request passes is what publishing asks", () => {
  for (const step of ["npm test", "npm run build", "npm run build:web", "npm run budgets", "npm run smoke"]) {
    for (const f of ["check", "publish"]) assert.ok(commands(flow(f)).includes(step), `${f}: ${step}`);
  }
});
