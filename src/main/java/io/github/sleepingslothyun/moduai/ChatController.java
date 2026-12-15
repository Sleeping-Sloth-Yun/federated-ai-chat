package io.github.sleepingslothyun.moduai;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@RestController
class ChatController {
    private static final int MAX_BODY_BYTES = 100_000;
    private static final int MAX_MESSAGES = 8;
    private static final int MAX_MESSAGE_LENGTH = 2_000;

    private final JsonMapper mapper;
    private final DemoChatService chat;

    ChatController(JsonMapper mapper, DemoChatService chat) {
        this.mapper = mapper;
        this.chat = chat;
    }

    @PostMapping(path = "/api/chat", consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<?> reply(HttpServletRequest request) throws IOException {
        if (request.getContentLengthLong() > MAX_BODY_BYTES) {
            return error(413, "요청 본문이 너무 큽니다.");
        }
        byte[] body = request.getInputStream().readNBytes(MAX_BODY_BYTES + 1);
        if (body.length > MAX_BODY_BYTES) {
            return error(413, "요청 본문이 너무 큽니다.");
        }

        JsonNode payload;
        try {
            payload = mapper.readTree(body);
        } catch (JacksonException exception) {
            return error(400, "메시지와 응답 방식을 확인해 주세요.");
        }
        if (payload == null || !payload.isObject()) {
            return error(400, "메시지와 응답 방식을 확인해 주세요.");
        }
        String mode = payload.path("mode").asString("");
        JsonNode messages = payload.path("messages");
        if (!(mode.equals("auto") || mode.equals("review"))
                || !messages.isArray() || messages.isEmpty() || messages.size() > MAX_MESSAGES) {
            return error(400, "메시지와 응답 방식을 확인해 주세요.");
        }

        List<String> history = new ArrayList<>(messages.size());
        for (JsonNode message : messages) {
            if (!message.isString()) {
                return error(400, "각 메시지는 1자 이상 2,000자 이하여야 합니다.");
            }
            String text = message.stringValue();
            if (text.isBlank() || text.length() > MAX_MESSAGE_LENGTH) {
                return error(400, "각 메시지는 1자 이상 2,000자 이하여야 합니다.");
            }
            history.add(text.strip());
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(chat.reply(history, mode.equals("review")));
    }

    private ResponseEntity<Map<String, String>> error(int status, String message) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
                .body(Map.of("error", message));
    }
}
