# 클라우드 이식 작업

Cloudflare Workers와 Supabase를 이용한 Office AI 클라우드 데모를 준비하고 있습니다. 기존 로컬 서버는 별도로 유지합니다.

## 구성

- **Cloudflare Workers**: 화면 자산 제공, 인증 확인, 문서 관리와 Gemini 요청 처리
- **Supabase Auth · PostgreSQL**: 개인 계정, 조직 정보, 추출 문서, 열람 범위와 임베딩 저장
- **Brevo Transactional Email**: 직원 초대와 비밀번호 설정 메일 발송
- **Gemini**: 문서·질문 임베딩과 검색 근거 기반 답변 생성
- **PDF.js · hwp.js · word-extractor**: PDF, HWP, Word 텍스트 추출

문서와 권한 변경은 데이터베이스 트랜잭션으로 처리합니다. 서버는 직원이 볼 수 있는 문서 조각만 검색·답변에 사용하고, 응답 전에 권한을 다시 확인합니다. 공개 자산은 화면과 PDF 처리 라이브러리로 제한하며 서버 키는 포함하지 않습니다.

### 부서·직급별 문서 열람 범위

문서 권한을 직급까지 지정하려면 기존 데이터베이스에 `position-permission-migration.sql`을 한 번 적용한 뒤 Worker 코드를 배포해야 합니다. 이 마이그레이션은 직급 ACL 테이블과 원자적 문서 권한 저장 함수를 추가합니다. 권한 변경 이력과 여러 관리자 관리를 사용하려면 `access-history-admin-migration.sql`도 적용합니다. 새 프로젝트에서는 `schema.sql`, `document-migration.sql`, `position-permission-migration.sql`, `document-batch-migration.sql`, `password-migration.sql`, `employee-deletion-migration.sql`, `access-history-admin-migration.sql` 순서로 적용합니다.

`access-history-admin-migration.sql`은 열람 범위가 실제로 달라질 때 이전·새 범위, 문서, 관리자, 변경 시각을 같은 데이터베이스 트랜잭션으로 기록합니다. 관리자만 이력을 조회할 수 있습니다. 직원 계정 화면에서는 직원을 관리자로 승격하거나 관리자를 직원으로 변경할 수 있고, 마지막 관리자는 강등할 수 없습니다. 본인 계정의 역할은 화면과 API에서 변경할 수 없습니다.

## 검증 상태

Cloudflare 로컬 실행 환경에서 가상 데이터로 로그인·문서 추가와 HWP·DOCX 샘플 추출을 확인했습니다. PDF.js를 보안 수정 버전으로 업데이트하고 샘플 PDF 추출을 확인했습니다. Supabase에서는 문서 일괄 저장의 실패 복구와 직원 삭제 시 권한 연결 정리를 가상 데이터로 확인하고 테스트 데이터를 롤백했습니다. 인증과 권한 단위 테스트도 수행했습니다.

관리자가 직원의 이메일·이름·부서·직급을 등록하면 Supabase Auth가 초대 링크를 만들고, Worker가 Brevo를 통해 발송합니다. 직원은 초대 링크에서 직접 비밀번호를 만든 뒤 로그인합니다. 비밀번호 재설정도 새 임시 비밀번호를 보여주는 대신 설정 링크를 이메일로 보냅니다. Supabase Auth 링크는 Cloudflare Worker 사이트 URL로 돌아오며, Worker는 링크의 사용자 토큰을 검증한 뒤 계정 설정을 완료합니다.

초대 메일을 활성화하려면 Cloudflare Worker Production에 `BREVO_API_KEY`를 Secret으로 등록하고, `BREVO_SENDER_EMAIL`과 선택적인 `BREVO_SENDER_NAME`을 일반 변수로 등록해야 합니다. 현재 API 키와 발신자 정보는 Cloudflare에 설정되어 있습니다. Brevo 발신자는 등록·검증되어 있어야 하며, Supabase Auth URL Configuration의 Redirect URLs에 배포 사이트 URL을 허용해야 합니다. 인증 링크가 깨지지 않도록 Brevo의 링크 클릭 추적도 꺼야 합니다. 코드 푸시 후 실제 초대 메일과 비밀번호 재설정 메일의 종단 간 수신 검증이 남아 있습니다. 비밀값은 저장소에 넣지 않습니다.

실제 고객 문서·개인정보를 사용하는 운영 시스템이 아닌 포트폴리오 및 가상 자료 데모입니다. 접근 권한과 초대 메일 흐름은 외부 설정 후 추가로 검증해야 합니다.
