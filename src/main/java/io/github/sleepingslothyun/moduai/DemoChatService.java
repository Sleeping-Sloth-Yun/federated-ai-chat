package io.github.sleepingslothyun.moduai;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

@Service
class DemoChatService {
    private final DemoRules rules;

    DemoChatService(JsonMapper mapper) throws IOException {
        try (InputStream source = new ClassPathResource("static/demo-agents.json").getInputStream()) {
            rules = mapper.readValue(source, DemoRules.class);
        }
    }

    Reply reply(List<String> history, boolean review) {
        for (String message : history.reversed()) {
            for (Agent agent : rules.agents()) {
                if (agent.terms().stream().anyMatch(message::contains)) {
                    Example example = agent.example();
                    boolean includeExample = example != null
                            && history.stream().anyMatch(text -> text.contains(example.term()));
                    String text = includeExample ? agent.text() + "\n\n" + example.text() : agent.text();
                    return new Reply(agent.name(), text, review ? agent.review() : null);
                }
            }
        }
        Reply fallback = rules.fallback();
        return new Reply(fallback.agent(), fallback.text(), review ? fallback.review() : null);
    }

    record Reply(String agent, String text, String review) {}
    private record DemoRules(List<Agent> agents, Reply fallback) {}
    private record Agent(String name, List<String> terms, String text, String review, Example example) {}
    private record Example(String term, String text) {}
}
