package io.github.sleepingslothyun.moduai;

import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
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

    ChatController(JsonMapper mapper) {
        this.mapper = mapper;
    }

    @GetMapping(path = "/api/status", produces = MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<Resource> status() {
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
                .cacheControl(CacheControl.noStore())
                .body(new ClassPathResource("static/service-status.json"));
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

        for (JsonNode message : messages) {
            if (!message.isString()) {
                return error(400, "각 메시지는 1자 이상 2,000자 이하여야 합니다.");
            }
            String text = message.stringValue();
            if (text.isBlank() || text.length() > MAX_MESSAGE_LENGTH) {
                return error(400, "각 메시지는 1자 이상 2,000자 이하여야 합니다.");
            }
        }
        return error(503, "연결된 공식 AI 서비스가 없습니다.");
    }

    private ResponseEntity<Map<String, String>> error(int status, String message) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
                .body(Map.of("error", message));
    }
}
