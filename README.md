# SNK3D Conector

App que roda num computador da oficina (Windows, Mac ou Linux), conversa com as impressoras 3D
pela rede local e manda o andamento das impressões para o [SNK3D](https://snk3d.com.br).
O navegador não consegue falar com impressoras na rede; o Conector faz essa ponte.

**Impressoras suportadas**

| Marca / sistema | Como conecta | O que precisa |
|---|---|---|
| Bambu Lab (X1, P1, P2, A1, H2) | MQTT local (8883) | IP, número de série, código de acesso LAN; Modo LAN ou Modo desenvolvedor ligado |
| Anycubic (Kobra X, Kobra S1, Kobra 3) | LAN Mode (18910 + MQTT 9883) | IP; LAN Mode ligado na impressora |
| Klipper / Moonraker (Creality K1/K2, Elegoo Neptune 4, Sovol, Voron, Anycubic com Rinkhals) | HTTP (7125) | IP |
| Prusa (MK4, MK3.9, Core One, XL, MINI) | PrusaLink | IP, usuário e senha (ou chave) |
| OctoPrint | HTTP | endereço e chave de API |
| Elegoo Centauri Carbon (SDCP) | WebSocket (3030) | IP |

**Privacidade:** endereços, códigos e senhas das impressoras ficam só no computador
(`config.json` na pasta de configuração). Para a nuvem vai apenas o status (estado, progresso,
tempo restante, nome do arquivo, temperaturas).

## Uso

1. Baixe o executável e abra. O painel abre em `http://127.0.0.1:7878`.
2. No SNK3D: **Impressoras → Conector → Gerar código**, e digite o código no painel.
3. Adicione cada impressora e escolha a qual impressora do SNK3D ela corresponde.

## Desenvolvimento

```
npm install
npm test
npm run build      # dist/conector.cjs
npm run sea        # executável único para o sistema atual
```

Variáveis: `SNK3D_API` (padrão https://snk3d.vercel.app), `SNK3D_CONECTOR_PORT` (7878),
`SNK3D_CONECTOR_DIR`, `SNK3D_NO_BROWSER`.

## Licença

AGPL-3.0-or-later. O aperto de mão local da Anycubic segue o protocolo documentado pelo projeto
[anycubic_ha_local](https://github.com/chrisfore/anycubic_ha_local) (AGPL-3.0).
Este Conector é um programa separado do SNK3D (que é um serviço fechado); os dois só conversam pela API HTTP.
