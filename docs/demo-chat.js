let demoRules;

async function loadDemoRules() {
  const url = new URL("./demo-agents.json", import.meta.url);
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("모의 응답 데이터를 불러오지 못했습니다.");
  return response.json();
}

export async function getDemoReply({ messages, mode }) {
  demoRules ??= await loadDemoRules();
  const review = mode === "review";

  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    const agent = demoRules.agents.find(candidate => candidate.terms.some(term => message.includes(term)));
    if (!agent) continue;

    const includeExample = agent.example && messages.some(text => text.includes(agent.example.term));
    return {
      agent: agent.name,
      text: includeExample ? agent.text + "\n\n" + agent.example.text : agent.text,
      review: review ? agent.review : null,
    };
  }

  const { agent, text, review: reviewText } = demoRules.fallback;
  return { agent, text, review: review ? reviewText : null };
}
