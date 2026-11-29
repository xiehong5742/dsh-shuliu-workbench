# 数流工坊 (Shuliu Workbench)

[中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md) | [한국어](README.ko.md)

数流工坊는 오픈 소스 로컬 데이터 워크플로 편집기이며, DeepSeek Harness의 Cordis 플러그인이기도 합니다. 데이터 소스, 정제, 집계 및 차트는 모두 캔버스 노드로 표현됩니다. 사용자는 단계를 드래그하고 연결한 후 구성한 다음, 전체 흐름이나 개별 노드를 실행할 수 있습니다.

## 로컬 실행

Node.js 22.12+가 필요합니다. 소스 루트 디렉터리로 이동한 후 다음을 실행하세요.

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd start
```

[数流工坊](http://127.0.0.1:4317)을 엽니다. 첫 실행 시 판매 주문부터 지역 비교 차트까지의 예제가 표시됩니다. 상단의 「새로 만들기」를 클릭하여 빈 캔버스를 저장할 수 있습니다.

워크벤치는 `127.0.0.1`만 수신합니다. `npm.cmd start -- --port 4320 --data C:\Data\shuliu`를 사용하여 포트와 데이터 디렉터리를 지정할 수 있습니다. 각 실행 인스턴스는 별도의 데이터 디렉터리를 사용해야 합니다.

독립 실행 모드에서는 환경 변수나 프로젝트 루트 디렉터리의 `.env`로 `DEEPSEEK_API_KEY`를 설정할 수 있습니다. `DEEPSEEK_MODEL`은 기본적으로 `deepseek-v4-flash`를 사용합니다. 모델 호출은 목표, 단계 요구 사항, 필드 이름 및 필요한 업스트림 작업 매개변수만 전송합니다. 파일의 데이터 행은 로컬에 유지됩니다.

## DeepSeek Harness에 설치하기

설치는 네이티브 `dsh` 번들 패키지 형식을 사용합니다. 릴리스 패키지가 포함된 디렉터리에서 다음 명령을 실행하세요. `web`은 사용 중인 호환 profile 이름으로 바꿀 수 있습니다.

```powershell
dsh plugin --profile web add ./dsh-shuliu-workbench-0.1.2.tgz
dsh --profile web
```

Windows 데스크톱 버전에 포함된 `dsh.cmd`가 PATH에 없으면 직접 호출할 수 있습니다. 예를 들어 PowerShell에서 다음 명령을 실행합니다.

```powershell
$dsh = Join-Path $env:LOCALAPPDATA 'Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd'
& $dsh plugin --profile desktop add ./dsh-shuliu-workbench-0.1.2.tgz
```

Harness 사이드바에서 「数流工坊」을 선택합니다. 사이드바 공간이 부족하면 「더 보기」를 통해 진입할 수 있습니다. `/shuliu` 로컬 명령도 워크벤치 주소를 반환합니다. [Harness가 실행한 워크벤치](http://127.0.0.1:4318)를 직접 열 수 있습니다. 모델 도구 이름은 `shuliu_workbench`이며, `goal`을 전달하면 검토 가능한 초안 링크가 생성됩니다.

플러그인은 Harness LLM 서비스를 통해 구성된 모델 자격 증명을 사용합니다. 기본 어댑터는 `deepseek-official`이며 모델은 `deepseek-v4-flash`입니다. 시작 전에 `SHULIU_HARNESS_PROVIDER`, `SHULIU_HARNESS_MODEL`, `SHULIU_PORT` 또는 `SHULIU_DATA_DIR`를 설정할 수 있습니다. Harness 모드의 기본 데이터 디렉터리는 `DSH_HOME/shuliu-workbench`입니다.

`dsh --profile web --dump-config`를 사용하여 `shuliu-workbench` 플러그인 레이어를 확인할 수 있습니다. 프레임워크 참고: [DeepSeek Harness 플러그인 패키징 문서](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.zh.md).

## 릴리스 패키지 및 문서

[v0.1.2 Release](https://github.com/xiehong5742/dsh-shuliu-workbench/releases/tag/v0.1.2)에서 설치 패키지를 다운로드하세요:

- `dsh-shuliu-workbench-0.1.2-portable.tgz` — **권장 버전**. 사전 컴파일된 인터페이스와 고정 버전의 모든 프로덕션 의존성이 내장되어 있어 인터페이스를 컴파일하거나 추가 플러그인 마켓플레이스가 필요하지 않습니다.
- `dsh-shuliu-workbench-0.1.2.tgz` — 표준 버전.

자세한 설치 단계, SHA-256 검증 방법 및 호환성 설명은 [INSTALL.md](INSTALL.md)를 참조하세요. 라이선스 조항은 [LICENSE](LICENSE), 버전 변경 이력은 [CHANGELOG.md](CHANGELOG.md)를 참조하세요.

## 사용 방법

1. 노드 라이브러리에서 「데이터 소스 추가」를 클릭하여 로컬 UTF-8 CSV, TSV, JSON, XLSX를 선택하거나 공개 HTTPS 데이터 URL을 입력합니다. XLSX는 워크시트를 선택할 수 있으며 기본적으로 첫 번째 시트를 읽습니다. JSON은 객체 배열과 `rows` 또는 `data`로 감싼 객체 배열을 지원합니다. 각 입력의 상한은 10 MB, 50,000행, 200열입니다.
2. 캔버스에서 노드를 드래그합니다. 오른쪽 출력 점을 다른 노드의 왼쪽 입력 점으로 끌어다 놓습니다. 각 입력 포트에는 한 줄이 연결되며, 이중 입력을 사용하는 연관 노드는 두 포트로 좌우 테이블을 각각 연결합니다. 연결선을 클릭하면 연결이 끊어집니다.
3. 노드 라이브러리에서 비즈니스 단계를 추가합니다. 먼저 요구 사항을 작성하고 저장한 다음 데이터와 코드를 연결하고 구성할 수 있습니다. 또는 최종 목표를 입력하고 「AI 목표 분해」를 선택한 뒤 초안을 검토하고 「캔버스에 적용」을 할 수 있습니다. 전체 오케스트레이션은 새로운 워크플로 버전을 생성합니다. 초안에서 참조되지 않은 노드는 원래 버전에서 확인할 수 있습니다.
4. 노드를 클릭하면 비즈니스 설명, 원래 요구 사항, 구현 코드 및 버전을 확인할 수 있습니다. 코드 패널에는 실행 가능한 JSON 프로그램이 표시됩니다. 실행 엔진은 검증된 작업과 매개변수를 해석합니다. 코드가 비어 있는 비즈니스 노드는 초안으로 유지할 수 있으며, 실행 시 구성이 필요하다는 안내가 표시됩니다.
5. 「이 노드 실행」을 사용하여 선택한 단계와 그 업스트림을 실행하거나, 「워크플로 실행」으로 전체 캔버스를 실행합니다. 성공한 각 노드는 테이블이나 차트를 미리 보고 전체 CSV를 내보낼 수 있습니다. 테이블 미리보기는 처음 200행을 표시하고, 차트는 최대 50개의 유효한 레코드를 그립니다.

## 버전 및 데이터 추적

- **워크플로 버전**은 목표, 노드 위치, 단계 버전 참조 및 연결을 기록합니다. 「버전 기록」을 통해 이전 캔버스와 해당 실행을 미리 볼 수 있으며, 복원하면 새로운 워크플로 버전이 생성됩니다. 레이아웃 이동처럼 실행에 영향을 주지 않는 버전은 원래 실행을 볼 수 있고, 결과 영역에는 원래 워크플로 버전 번호가 유지됩니다.
- **단계 버전**은 해당 노드의 원래 요구 사항과 저장된 각 수정 사항을 보존합니다. 각 버전에는 요구 사항, 비즈니스 설명, 구현 프로그램, 출처, 애플리케이션 버전 및 시간이 포함됩니다. 개별적으로 복원하여 새로운 단계 버전으로 만들 수 있습니다. 워크벤치는 모델 채팅이나 적용되지 않은 초안을 디스크에 저장하지 않습니다.
- **실행 기록**은 워크플로 버전, 단계 버전, 실행 엔진 버전 및 SHA-256에 연결됩니다. 각 노드는 구현, 업스트림 입력 및 결과 검증 값을 기록합니다. 데이터 소스를 가져올 때 변경 불가능한 스냅샷이 저장되며, 다시 가져오거나 교체하면 새로운 노드 버전이 생성됩니다. 원래 실행 결과는 이전 버전이나 실행 번호로 조회할 수 있습니다.
- **애플리케이션 릴리스**는 `package.json`, `CHANGELOG.md` 및 Git `vX.Y.Z` 태그로 표시됩니다. 설치 패키지 파일 이름에 동일한 버전이 포함됩니다. 검증 후 `npm version patch|minor|major`로 버전을 업데이트하고 릴리스 태그를 만듭니다. 소스 저장소는 `git switch --detach v0.1.0`으로 초기 릴리스로 돌아갈 수 있으며, 보관된 해당 `.tgz`를 사용하면 Harness 플러그인을 롤백할 수 있습니다. 롤백 전에 데이터 디렉터리를 백업하고 `release.format`을 확인하세요. 버전 스냅샷 데이터에는 이전 애플리케이션 바이너리가 포함되지 않습니다. 실행 시에는 현재 설치된 버전을 사용합니다.

로컬 데이터 디렉터리에는 `project.json`, `data/`, `results/`가 포함됩니다. 워크벤치를 중지한 후 전체를 복사하여 백업할 수 있습니다. 현재 버전은 단일 프로젝트와 로컬 실행 모델을 사용합니다. 데이터 소스는 테이블 스냅샷으로 가져와야 합니다. 데이터베이스 및 지속적으로 갱신되는 커넥터는 데이터 소스 계층을 통해 확장할 수 있습니다.

## 개발 및 릴리스

```powershell
npm.cmd run build
npm.cmd test
npm.cmd pack
```

개발 시에는 먼저 `npm.cmd start`를 실행한 다음, `npm.cmd run dev`로 로컬 API 프록시가 포함된 Vite 서비스를 시작합니다. 구현 진입점은 `src/main.jsx`, `lib/operations.mjs`, `lib/store.mjs`, `lib/planner.mjs`, `plugin.mjs`입니다.

워크플로 모델, 연산 노드 및 편집기의 설계는 각각 [KNIME core](https://github.com/knime-oss/knime-core), [KNIME base](https://github.com/knime-oss/knime-base), [KNIME workbench](https://github.com/knime-oss/knime-workbench)를 참고했습니다. 구현은 독립적으로 작성되었으며 Apache-2.0 라이선스로 배포됩니다.
