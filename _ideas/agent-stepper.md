---
idea_id: agent-stepper
title: Agent Stepper
kind: Agents · learning tool
promise: Watch an AI agent work one step at a time, and understand what it did and why.
meta_description: "Agent Stepper is a proposal: watch an AI agent loop one step at a time, with the plan, each tool call, the cost, and where it fails. Vote or sign up early."
og_alt: "Agent Stepper, a proposal from The Intelliwise: watch an AI agent loop one step at a time."
hero_note: A proposal from The Intelliwise. Not built yet.
problem:
  - AI agents can plan, call tools and try again. But most of the time you only see the final answer. When it is wrong, slow or expensive, it is hard to see where things went off track.
  - For people learning agents, this makes it hard to build a clear picture of how an agent loop works.
who:
  - Developers learning how agents work
  - Developers who build agents and want to see where they fail
  - Teachers and students who want to show an agent step by step
can_do:
  - Give the agent a task and watch it work one step at a time.
  - Move forward and back through the steps, like a video player.
  - See the plan, each tool call and its result at every step.
  - See the cost of each step, and the total so far.
  - See where it failed or went in a loop, and what happened just before.
  - Try small example tasks to learn common agent patterns.
scenario_intro: Here is how a session could feel.
scenario:
  - You give the agent a task: "Find the cheapest flight for these dates and write a short summary."
  - You press Next step. Step 1 shows the plan. Step 2 shows a search tool call and its results.
  - In step 4, the agent calls the same search again with no new result. The stepper marks this as a loop.
  - You step back to see what led to it. Now you understand the problem, and you know what to change.
v1:
  - Run a few example tasks and step through them
  - Show the plan, tool calls and results for each step
  - Show the cost per step
  - Mark failed steps and loops
later:
  - Load a run from your own agent
  - Compare two runs of the same task
  - Share a step-by-step walkthrough as a link
early:
  - Early access to try the first version before it opens to everyone.
  - A say in the example tasks and features. We would ask early sign-ups what they want to learn.
  - Founding-member pricing, if we ever charge for it. Nothing is decided yet.
faq:
  - q: Is Agent Stepper available now?
    a: No. It is a proposal. Votes and early sign-ups help decide if it gets built.
  - q: What is an AI agent?
    a: An AI agent is a program that uses AI to plan a task, use tools such as search, and keep going until the task is done.
  - q: Is it only for learning?
    a: Learning is the main goal. It could also help developers debug their own agents later.
  - q: Does signing up cost anything?
    a: No. It is not a payment. It only tells us that you are interested.
---
