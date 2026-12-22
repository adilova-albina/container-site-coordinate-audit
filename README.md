# Контур — уточнение координат контейнерных площадок

Учебный проект для системы контроля вывоза мусора. В реестре неточные координаты площадок, поэтому система не видит вывоз и открывает ложные нарушения. В проекте описан процесс уточнения точек и сделан прототип:

- **экипаж перевозчика** на телефоне едет по маршруту, нажимает «Я на месте», делает фото и отправляет точку;
- **оператор** на компьютере проверяет фото, точность и сдвиг, принимает точку или возвращает её на повторный выезд, выгружает CSV для CRM.

## Что в репозитории

| Папка | Что внутри |
|---|---|
| [`coordinate-audit/`](coordinate-audit/) | Прототип: React + TypeScript + Vite + Leaflet. Подробности в [README приложения](coordinate-audit/README.md). |
| [`docs/`](docs/) | Требования и процесс: [md](docs/requirements-and-process.md), [docx](docs/requirements-and-process.docx), [pdf](docs/requirements-and-process.pdf), [html](docs/requirements-and-process.html); BPMN-модель [`process.bpmn`](docs/process.bpmn) и схема [`process-diagram.png`](docs/process-diagram.png); карточки Trello [`trello-import.csv`](docs/trello-import.csv). |
| [`scripts/`](scripts/) | Python-скрипты, которые собирают документы и схему в `docs/`. |
| [`data/`](data/) | Исходные данные: 60 учебных площадок (`platforms.json`). |
| [`задание/`](задание/) | Текст задания и письмо руководителя. `mock/portal-stats.json` относится к прошлому заданию и в проекте не используется. |

## Что скачать

1. **Git** — https://git-scm.com/downloads (чтобы скачать репозиторий).
2. **Node.js 20 или новее** (вместе с ним ставится npm) — https://nodejs.org, версия LTS. Проверка:
   ```powershell
   node -v
   npm -v
   ```
3. **Браузер Chrome или Edge** — для работы прототипа и проверки геолокации.
4. *Необязательно:* **Python 3.10+** — https://www.python.org, только если нужно пересобрать документы и схему.

Без Git можно скачать архив: на странице репозитория **Code → Download ZIP**, затем распаковать.

## Как запустить прототип

```powershell
git clone https://github.com/adilova-albina/container-site-coordinate-audit.git
```
```powershell
cd container-site-coordinate-audit/coordinate-audit
```
```powershell
npm install
```
```powershell
npm run dev
```

Откройте в браузере http://localhost:5173.

- **Геолокация на компьютере:** Chrome → F12 → ⋮ → More tools → **Sensors** → Location: задайте широту, долготу и точность (accuracy), например 10 м.
- **На телефоне** (компьютер и телефон в одной Wi-Fi сети): запустите `npm run dev:https` и откройте на телефоне `https://<IP-компьютера>:5173`. Браузер предупредит о сертификате — согласитесь. Без HTTPS телефон не отдаёт геопозицию.
- **Сборка для показа:** `npm run build` (результат в `coordinate-audit/dist`), просмотр сборки: `npm run preview`.

Данные (замеры, фото, решения оператора) хранятся в браузере (`localStorage`). Кнопка «очистить демо-данные» внизу страницы сбрасывает их.

## Как пересобрать документы и схему

Нужно, если вы поменяли `docs/requirements-and-process.md` или раскладку схемы в `scripts/draw_process_diagram.py`.

```powershell
pip install pillow python-docx pypdf
```
```powershell
python scripts/draw_process_diagram.py; python scripts/build_deliverable.py; python scripts/render_pdf.py
```

Первый скрипт создаёт `docs/process.bpmn` и `docs/process-diagram.png`, второй — `docx` и `html`, третий — `pdf`. Схему BPMN можно открыть и в https://demo.bpmn.io или Camunda Modeler.

## Ссылки
- Figma: https://www.figma.com/design/9Ggjg1s30tS2V9HMHhyysn/Albina-work?node-id=0-1&t=UmhDKPldTZzgKkm1-1
- Макеты Figma v2: файл [`docs/figma/kontur-v2.fig`](docs/figma/kontur-v2.fig) (открыть в Figma через File → Import), картинки экранов — [`docs/figma/png/`](docs/figma/png/), описание — [`docs/figma/README.md`](docs/figma/README.md)
- Доска Trello: https://trello.com/b/vnXVrfBk
