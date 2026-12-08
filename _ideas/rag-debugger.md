---
idea_id: rag-debugger
title: RAG Debugger
kind: RAG · developer tool
promise: See which parts of your documents were found, which were missed, and why the answer went wrong.
meta_description: "RAG Debugger is a proposal: load your documents and a question, see which parts were found, which were missed, and why the answer went wrong. Vote or sign up early."
og_alt: "RAG Debugger, a proposal from The Intelliwise: see why a document Q&A answer went wrong."
hero_note: A proposal from The Intelliwise. Not built yet.
problem:
  - When a RAG app (an app that answers questions from your own documents) gives a wrong answer, it is often not clear why. Did it pick the wrong part of the documents? Did it miss the right part? Or did it find the right part and still answer badly?
  - Today many developers debug this by adding log lines and reading long outputs. That takes time, and it is hard to explain to the rest of the team.
who:
  - Developers building search and RAG apps
  - Teams checking answer quality before they launch
  - People learning how RAG works and why it fails
can_do:
  - Load your documents and ask a question, the same way your users would.
  - See which parts of your documents were found for that question.
  - See which useful parts were missed, even if they had the answer.
  - Read a plain explanation of why the answer went wrong.
  - Change a setting, run the same question again, and compare the two results.
  - Keep a list of test questions, so you can check them again after every change.
scenario_intro: Here is how a debugging session could feel.
scenario:
  - A user asks your support bot about the refund period. The bot says 30 days, but your policy says 14.
  - You load the policy documents and the same question into RAG Debugger.
  - It shows that the bot used an old FAQ page, and missed the newer policy page that has the right answer.
  - You fix how the documents are prepared, run the question again, and see the right page at the top. The answer is now correct.
v1:
  - Load documents and a question
  - See the parts that were found, and the parts that were missed
  - A plain explanation of what went wrong
  - Compare two runs of the same question
later:
  - Saved test sets that you can run again after each change
  - Sharing a debug report with your team
  - Support for more document types
early:
  - Early access to try the first version before it opens to everyone.
  - A say in what it shows first. We would ask early sign-ups which problems they debug most.
  - Founding-member pricing, if we ever charge for it. Nothing is decided yet.
faq:
  - q: Is RAG Debugger available now?
    a: No. It is a proposal. Votes and early sign-ups help decide if it gets built.
  - q: What does RAG mean?
    a: RAG stands for retrieval-augmented generation. It means an AI app that first finds relevant parts of your documents, and then writes an answer using them.
  - q: Do I need to change my app to use it?
    a: The first version is planned as a separate tool. You load your documents and a question, and look at the results.
  - q: Does signing up cost anything?
    a: No. It is not a payment. It only tells us that you are interested.
---
