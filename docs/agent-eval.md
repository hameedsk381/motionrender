# Evaluating a fresh agent

The question this answers: can an agent that has never seen MotionRender, given only the folder `mr setup` prepares and a brief, deliver a finished video that passes the engine's own review? It is measured, not guessed.

```sh
# a registry version or a packed tarball; the claude runner starts `claude -p` in the sandbox
node scripts/agent-eval.mjs --package motionrender@0.12.5 --runner claude --brief launch-15s
node scripts/agent-eval.mjs --package ./motionrender-0.12.5.tgz --runner claude --offline      # skip the briefs that need a voice (the network)
node scripts/agent-eval.mjs --package ./motionrender-0.12.5.tgz --runner "node my-agent.mjs {promptFile} {dir}"
node scripts/agent-eval.mjs --package ./motionrender-0.12.5.tgz --selftest                    # checks the harness itself
node scripts/agent-eval.mjs --package ./motionrender-0.12.5.tgz --runner claude --dry-run     # prints the prompts only
```

## What a run does

1. Makes an empty project folder, installs the package the way a user would (`npm install`, with esbuild, react and react-dom, and `@react-three/fiber` and `three` for the 3D brief), and runs `mr setup .` so AGENTS.md and the skills are there.
2. Gives the agent the brief and one rule: save the finished video as `out.mp4`, and stop when `mr make` on the source has no errors. The agent is told to decide and carry on, not to ask.
3. Traces every `mr` command the agent runs (`MR_TRACE_FILE`, a line of JSON per command: what, how long, exit code). With the variable unset nothing is written.
4. Judges what is left behind, independently of what the agent says about it.

## What is judged

| Check | Passes when |
|---|---|
| delivered | `out.mp4` exists |
| size, length | the brief's width, height and length (with a tolerance) |
| sound, loudness | there is an audio track, and it is within 3 LUFS of the target (briefs that ask for sound) |
| review | `mr make` on the agent's source reports no errors (warnings are counted, not failed) |
| copy | every phrase the brief demanded appears in the agent's source files |
| not black, not frozen | under 1.5 s of black, under 40% of the picture frozen |

The report (`report.md` and `report.json` under `artifacts/agent-eval/<time>`) also lists, per brief: the agent's time, how many commands it ran, how many failed and which, how many times it ran `make` and rendered, which `mr guide` pages it read, and, when the runner reports them, turns and cost.

## The briefs

`scripts/agent-eval/briefs.json`: a 15 s landscape launch, a 10 s data story, a narrated vertical explainer, a Telugu faceless reel and a 3D explainer. Three need the network (the voice). Add a brief by adding an entry: an id, a prompt written as a user would write it, and a `must` block.

## What it does not do

- It does not judge taste. A passing video can still look generic; scoring that needs people (see `D:\bench`-style blind review).
- The claude runner allows Bash, Read, Write, Edit, Glob and Grep in a temporary folder. That is not a jail. Run the harness in a container or a throwaway machine to isolate it.
- One run is one sample. Agents are not deterministic: repeat a brief a few times (`--brief launch-15s` again) before trusting a difference between two versions.

## The self-test

`--selftest` runs two scripted agents through the whole path: one that renders the starter video (it must pass) and one that does nothing (it must fail). If either verdict is wrong the command exits non-zero, so a harness that cannot fail is caught before it is used on a real agent.
