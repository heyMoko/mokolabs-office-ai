# 평가 자료

- `employee-import-cases.csv`와 설명 문서는 실제 메일을 보내지 않는 대량 직원 가져오기 검증 자료입니다.
- `rag-golden-set.json`은 샘플 문서에서 기대 답과 근거를 정리한 한국어 질의응답 평가 세트입니다.
- `run-gemini-rag-evaluation.mjs`는 앱과 같은 문단 청킹, Gemini 임베딩, 코사인 유사도 0.5, 상위 3개 선택, Gemini 답변 생성을 가상 샘플에 실행합니다.
- 결과는 `results/rag-evaluation-results.csv`와 `results/rag-evaluation-transcripts.jsonl`에 저장됩니다. API 키는 현재 터미널 세션의 `GEMINI_API_KEY` 환경 변수로 전달하며 저장소 파일에는 넣지 않습니다.
- CSV는 기대 출처 검색 여부를 자동 판정합니다. 답변 근거·필수 조건·무응답 여부는 transcript와 기대 사실을 비교해 사람이 0/1로 채점하도록 비워둡니다. 의미가 유사한 문장과 사실 오류를 문자열 포함 여부만으로 안정적으로 판정할 수 없기 때문입니다.
- 현재 실행 환경에는 Gemini API 키가 없어 실측 응답과 점수는 아직 생성되지 않았습니다. 파일럿 전 30문항 평가를 실행하고 수동 채점까지 완료해야 합니다. 실행 시 가상 문서·질문이 Google Gemini로 전송되고 API 사용량을 소비할 수 있습니다.

저장소 루트에서 Node.js로 실행합니다. 먼저 현재 PowerShell 세션에 `GEMINI_API_KEY`를 설정하고 `node deployment/evaluations/run-gemini-rag-evaluation.mjs`를 실행합니다. 결과 폴더는 로컬에 생성되며, 검토 전까지 transcript를 Git에 추가하지 않습니다.

## 채점 기준

각 질문에서 다음을 0/1로 기록합니다.

1. 기대 문서가 상위 검색 출처에 포함되는가?
2. 답변이 자료에 의해 뒷받침되는가?
3. 승인 구간·예외·기한 등 필수 조건을 빠뜨리지 않았는가?
4. 답이 없는 질문에서 추측하지 않고 모른다고 안내하는가?

30문항의 출처 적중률, 답변 근거 충실도, 필수 조건 보존율, 무응답 정확도를 계산합니다. 잘못된 승인·금액·기한 답변은 별도로 기록합니다. 평가 자료는 가상 샘플에 한정합니다.
