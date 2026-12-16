# 고객사별 독립 구축 설정

고객사마다 별도 저장소, Cloudflare Worker, Supabase 프로젝트를 사용합니다. 이 파일은 구축 담당자용입니다.

## 화면 설정

1. `deployment/customer.example.json`을 `deployment/customer.json`으로 복사합니다.
2. 회사명, 제품명, 상단 표시 문구와 화면 안내를 수정합니다.
3. 고객사 로고를 `assets/customer-logo.png`로 넣거나 `logoPath`를 실제 파일명으로 바꿉니다. PNG와 WebP를 지원합니다.
4. `npm run build:cloud`로 화면을 생성합니다. 설정 오류나 로고 파일 누락 시 빌드가 실패합니다.

`customer.json`에는 공개 가능한 화면 문구와 로고 경로만 넣습니다. 고객사 저장소에는 해당 고객사 설정을 커밋할 수 있습니다. API 키와 비밀번호는 넣지 않습니다.

## 고객사별 서버 연결

- `node deployment/prepare-customer.mjs 고객사-worker-이름`을 실행합니다. `deployment/customer-output/`에 고객사 Worker 설정, 순서대로 합친 SQL, 인계 기록지가 생성됩니다. 이 폴더는 Git에서 제외됩니다.
- `npm run build:cloud`로 고객사 화면을 만들고 `npx wrangler deploy --dry-run --config deployment/customer-output/wrangler.toml`로 배포 구성을 먼저 검사합니다.
- 새 Supabase 프로젝트에서 `deployment/customer-output/migrations.sql`을 SQL Editor로 실행합니다. 기존 운영 DB에 이 묶음 파일을 다시 적용하지 말고, 변경된 마이그레이션만 백업과 검토 후 적용합니다.
- Supabase URL, 비밀키, Gemini API 키, Brevo API 키는 각 고객사 Worker 환경 변수와 Secret에 설정합니다.
- Cloudflare와 Supabase 계정, 프로젝트, 도메인은 고객사별로 따로 만들고 소유권을 인계합니다. 준비 도구가 외부 서비스를 자동 생성하거나 배포하지는 않습니다.
- 부서·직급은 배포 후 조직 관리 화면에서 등록합니다. 직원과 문서는 고객사 계정에만 추가합니다.
- Gemini 답변 모델은 Worker의 `GEMINI_MODEL`로 변경할 수 있습니다. 임베딩 모델과 버전 변경은 저장된 임베딩 재생성이 필요합니다.

## 템플릿 업데이트

고객사 저장소에 원본 템플릿을 `template` 원격 저장소로 연결합니다. 현재 변경사항을 커밋한 뒤 `git fetch template`과 `node deployment/check-template-update.mjs template main`을 실행합니다. 변경 파일과 예상 충돌을 먼저 검토한 다음 별도 브랜치에서 병합합니다. 화면 설정, 고객사별 기능, 데이터베이스 마이그레이션을 검토하고 테스트한 뒤 배포합니다. 고객사 문서와 비밀값은 템플릿으로 옮기지 않습니다.

## 인계

`deployment/CUSTOMER_HANDOFF_CHECKLIST.md`를 고객사마다 복사해 작성하고, 생성된 `handoff.md`에 실제 구성과 담당자를 기록합니다. 비밀값 자체는 어느 파일에도 기록하지 않습니다.
