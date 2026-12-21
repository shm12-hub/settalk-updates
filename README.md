# SetTalk Personal 4.2.0 코드 검토본

배포용 설치 파일은 별도로 관리합니다. 이 브랜치는 검토용이며 실제 계정, 서비스 식별자 및 일부 예시 이름을 치환했습니다. 개인 데이터, 서명용 비밀 키, 폰트·PNG·WASM 및 외부 라이브러리 번들(Three.js, Transformers, ONNX Runtime)은 포함하지 않았습니다. 화면 실행과 실서비스 배포에는 사용할 수 없습니다.

| 검토 항목 | 파일 |
| --- | --- |
| 업무 분배, 재시작, 저장 | [secretary.mjs](secretary.mjs) |
| 독립 검수, 수정 제한, 성과 | [quality.mjs](quality.mjs) |
| 검수 테스트 | [quality-test.mjs](quality-test.mjs) |
| 서버, 업데이트 | [server.mjs](server.mjs), [stable.mjs](stable.mjs) |
| 직원 연결, 채팅 | [pc.cjs](pc.cjs), [worker/office.js](worker/office.js), [public/rooms.js](public/rooms.js) |
| 비서실 화면 | [public/secretary.js](public/secretary.js) |

Node.js 24에서 다음 명령으로 모의 검수 테스트를 실행할 수 있습니다.

```sh
node quality-test.mjs
```

검토 시 담당자 중복, 이전 대화 노출, 호출 한도 초과, 재시작 후 중복 처리, 승인 전 외부 작업 여부를 확인해 주세요.
