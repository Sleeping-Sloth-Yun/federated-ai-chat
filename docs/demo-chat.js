export const maxMessageLength = 2000;

const agents = {
  travel: {
    name: "일정 계획",
    matches: /여행|부산|기차|숙소|교통|일정|예약|동선/u,
    answer: "출발 시간, 꼭 가고 싶은 곳, 귀가 시간을 먼저 정해 보세요.\n\n오전과 오후에 각각 방문할 곳을 하나씩 정하고, 점심 장소는 두 곳 사이에서 골라 보세요. 이동 시간을 포함해서 일정을 짜고, 실제 교통 시간과 운영 시간은 출발 전에 확인해 주세요.",
    check: "이 일정은 예시입니다. 교통편, 운영시간, 예약 가능 여부를 실제로 조회하지 않았습니다.",
  },
  information: {
    name: "생활 안내",
    matches: /지원|공고|복지|정책|자격|신청|서류|혜택/u,
    answer: "지원 공고에서는 신청 기간, 대상 조건, 제출 서류, 신청 경로를 확인해 보세요.\n\n나이·거주지·소득 조건은 사업마다 다르고 변경 공고가 나올 수 있어요. 사업명과 시행 기관을 확인한 다음, 해당 기관의 최신 공고에서 조건을 대조하는 순서로 살펴보면 됩니다.",
    check: "이 응답에는 특정 사업의 신청 조건이나 수혜 자격에 관한 검증된 결론이 없습니다.",
  },
  evidence: {
    name: "근거 확인",
    matches: /근거|출처|비교|검증|정확|안내문/u,
    answer: "먼저 두 안내문의 작성 기관과 날짜, 적용 대상부터 나란히 놓고 보세요.\n\n내용이 다르면 원문 공고와 정정 공지를 확인하세요. 같은 자료를 인용한 글이 여럿이라면 하나의 근거로 보고, 원문에서도 차이가 해결되지 않으면 어느 항목이 확인되지 않았는지 적어 두세요.",
    check: "이 응답은 출처 비교 방법의 예시입니다. 개별 문서의 내용은 확인하지 않았습니다.",
  },
};

export function validateChatRequest(input) {
  if (!input || !["auto", "review"].includes(input.mode) ||
      !Array.isArray(input.messages) || input.messages.length === 0 || input.messages.length > 8) {
    throw new TypeError("메시지와 응답 방식을 확인해 주세요.");
  }
  const messages = input.messages.map(message => {
    if (typeof message !== "string" || !message.trim() || message.length > maxMessageLength) {
      throw new TypeError("각 메시지는 1자 이상 2,000자 이하여야 합니다.");
    }
    return message.trim();
  });
  return { messages, mode: input.mode };
}

export function getDemoReply(input) {
  const { messages, mode } = validateChatRequest(input);
  const agent = messages.toReversed()
    .map(message => [agents.evidence, agents.travel, agents.information]
      .find(candidate => candidate.matches.test(message)))
    .find(Boolean);
  if (!agent) {
    return {
      agent: "질문 분류",
      text: "이 데모는 일정 계획, 생활 안내, 근거 확인을 체험할 수 있어요. 궁금한 일정이나 지원 제도, 비교할 안내문에 관해 질문해 보세요.",
      review: mode === "review" ? "시뮬레이션: 질문의 분야를 정하면 검토 예시를 볼 수 있습니다." : null,
    };
  }
  const busanExample = agent === agents.travel && messages.some(message => /부산/u.test(message))
    ? "\n\n부산역 출발 예시로는 오전 흰여울문화마을, 점심 남포동, 오후 자갈치시장처럼 권역을 묶어 볼 수 있어요."
    : "";
  return {
    agent: agent.name,
    text: agent.answer + busanExample,
    review: mode === "review" ? "교차 검토 예시 · " + agent.check : null,
  };
}
