# pfSense DHCP Dashboard

> [!CAUTION]
> MAC 주소 등 민감 정보가 포함되어 있기 때문에 반드시 내부망 전용으로 사용해야 합니다.

![Dashboard](./docs/page.png)

## Features

- pfSense DHCP 서버에 할당된 IP 주소와 클라이언트 정보를 보여줍니다.
- 클라이언트를 Topology View 형태로 확인할 수 있습니다.
- 자동 새로고침을 지원합니다.

## Get Started

> [!TIP]
> 대시보드 사용을 위해 [pfSense REST API](https://pfrest.org/) 플러그인이 필요합니다.

1. pfSense API Key를 발급받습니다.
2. `.env` 파일을 생성하고 다음과 같이 설정합니다.

```env
PFSENSE_BASE_URL=<pfSense API URL>
PFSENSE_API_KEY=<pfSense API Key>
PFSENSE_API_TIMEOUT_MS=10000
PFSENSE_ALLOW_INSECURE_TLS=false
```
3. 프로젝트를 실행합니다.

- 자동으로 내부IP로만 접속할 수 있도록 설정됩니다.
- Docker을 사용하는 경우 `local-only-server` 스크립트를 사용해 내부IP로만 접속할 수 있도록 설정할 수 있습니다.

```bash
npm install
npm start
```

## License

[GPL-3.0 License](./LICENSE)
