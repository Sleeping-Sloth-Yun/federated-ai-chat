# 모두의 AI 공식 연동 조사

2026년 12월 15일 기준으로, 외부 개발자가 아래 세 서비스를 직접 호출할 수 있는 공개 대화 API 문서, 키 발급 방법, MCP 서버 또는 A2A Agent Card를 확인하지 못했다. 파트너용 연동을 제공하는지는 각 운영사 확인이 필요하다.

| 서비스 | 공식 자료에서 확인한 이용 경로와 연동 범위 | 외부 채팅 연동 |
|---|---|---|
| SK텔레콤 에이닷올(A.ll) | 앱·웹·전화·문자에서 이용할 수 있다. 출시 자료에 나온 공식 API는 에이닷올이 공공기관과 전문 파트너의 기능을 이용하기 위한 연동이다. [SK텔레콤 뉴스룸](https://news.sktelecom.com/233980) | 공개 규격 미확인 |
| KT 이음큐브 | 앱·웹·전화·TV 등에서 이용할 수 있다. 공개 안내는 생활 분야별 AI 기능과 사용자 이용 경로를 설명한다. [KT 이음큐브](https://ax.kt.com/eeumcube) · [모두의 AI 서비스 안내](https://ai4all.go.kr/page/service?tab=kt) | 공개 규격 미확인 |
| 카카오 톡톡박사 | 카카오톡에서 이용한다. 카카오디벨로퍼스에 공개된 카카오톡 메시지 기능은 메시지 전송과 공유를 제공한다. [카카오 출시 발표](https://www.kakaocorp.com/page/detail/12228?lang=KOR) · [카카오 개발자 문서](https://developers.kakao.com/docs/ko/rest-api/reference) | 공개 규격 미확인 |

실제 연동 범위는 모두의 AI 공식 참여 서비스로 한정한다. 운영사가 제공하는 개발자 또는 파트너 문서에서 호출 방법, 인증, 이용 조건을 확인한 후 해당 서비스의 서버용 Adapter를 구현한다.

현재 세 서비스는 모두 **끊김**으로 표시된다. 이 값은 이 프로젝트의 API 연결 상태를 뜻한다. Java 서버의 `GET /api/status`에서 상태를 확인할 수 있으며, 연결된 서비스가 없을 때 `POST /api/chat`은 `503 Service Unavailable`을 반환한다.

연동 상태 패널은 좋음, 나쁨, 점검, 오류, 장애, 끊김의 여섯 상태를 지원한다. 서비스 식별용 로고의 출처는 [모두의 AI 공식 CI 소개](https://ai4all.go.kr/page/about)와 [공식 서비스 안내](https://ai4all.go.kr/page/service?tab=skt)다.
