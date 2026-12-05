# UnoAuth Developer CLI — Руководство разработчика

Официальная консольная утилита `unoauth` предназначена для автоматизации управления приложениями, лицензиями, релизами, вебхуками и аудитом безопасности на платформе **UnoAuth** без использования браузера.

CLI работает исключительно через **публичный Developer REST API** и не зависит от сторонних npm-пакетов (Zero External Dependencies).

---

## 📑 Содержание

1. [Установка и запуск](#установка-и-запуск)
2. [Архитектура безопасности и конфигурация](#архитектура-безопасности-и-конфигурация)
3. [Переменные окружения](#переменные-окружения)
4. [Глобальные флаги](#глобальные-флаги)
5. [Коды завершения (Exit Codes)](#коды-завершения-exit-codes)
6. [Справочник команд](#справочник-команд)
   - [Авторизация (`login`, `logout`)](#1-авторизация)
   - [Приложения (`app`)](#2-приложения)
   - [Лицензии (`license`)](#3-лицензии)
   - [Релизы (`release`)](#4-релизы)
   - [Вебхуки (`webhook`)](#5-вебхуки)
   - [Журнал аудита (`logs`)](#6-журнал-аудита)
7. [Примеры автоматизации и CI/CD](#примеры-автоматизации-и-cicd)

---

## Установка и запуск

### Глобальная установка через npm
В директории проекта выполните:
```bash
npm link
# Теперь команда `unoauth` доступна глобально в системе:
unoauth --version
```

### Запуск напрямую без глобальной установки
```bash
node ./bin/unoauth.js --help
```

---

## Архитектура безопасности и конфигурация

### Файл конфигурации `~/.unoauth/config.json`
По умолчанию CLI сохраняет сессию и настройки в директорию профиля пользователя:
- **Linux / macOS**: `~/.unoauth/config.json`
- **Windows**: `C:\Users\<User>\.unoauth\config.json`
- Путь можно переопределить через переменную окружения `UNAUTH_CONFIG`.

### Принципы безопасности:
1. **Никаких паролей в открытом виде**: CLI никогда не сохраняет введенные пароли в конфигурационные файлы или логи. Сохраняется только сессионный JWT-токен или API-ключ.
2. **Ограниченные права доступа к файлу (chmod 0600)**: На POSIX-совместимых системах файл создается с маской прав `0600` (чтение/запись разрешены только владельцу текущего процесса), а родительская папка — с маской `0700`.
3. **Безопасный интерактивный ввод паролей**: При вызове `unoauth login` без параметров пароль запрашивается в скрытом терминальном режиме (символы маскируются звездочками `*`, поддерживается Backspace и корректное прерывание Ctrl+C).
4. **Очистка токенов при выходе**: Команда `unoauth logout` отзывает токен на сервере и стирает учетные данные из локального файла.

---

## Переменные окружения

CLI поддерживает бесшовную интеграцию в headless-окружения (Docker, CI/CD, Kubernetes) через переменные окружения:

| Переменная | Описание | Значение по умолчанию |
|------------|----------|------------------------|
| `UNAUTH_API_URL` | URL-адрес сервера платформы UnoAuth | `http://127.0.0.1:3000` |
| `UNAUTH_TOKEN` | Bearer JWT-токен авторизации (приоритет над конфигом) | — |
| `UNAUTH_API_KEY` | Персональный API-ключ разработчика | — |
| `UNAUTH_CONFIG` | Пользовательский путь к файлу `config.json` | `~/.unoauth/config.json` |

---

## Глобальные флаги

Флаги могут передаваться любой команде CLI:

- `--json` — вывод результата в машинно-читаемом формате JSON (без ANSI-раскраски, идеально для парсинга `jq`).
- `--api-url <url>` — задать базовый URL API сервера UnoAuth для текущего вызова.
- `--token <token>` — использовать конкретный JWT-токен для авторизации вызова.
- `--api-key <key>` — использовать конкретный API-ключ для авторизации вызова.
- `--help`, `-h` — отобразить контекстную справку по командам и параметрам.
- `--version`, `-v` — вывести текущую версию CLI.

---

## Коды завершения (Exit Codes)

Для надежной интеграции в Bash/PowerShell скрипты CLI возвращает стандартизированные коды выхода:

| Код | Символическое имя | Описание |
|:---:|-------------------|----------|
| **0** | `SUCCESS` | Команда успешно выполнена. |
| **1** | `GENERAL_ERROR` | Ошибка сервера (HTTP 500, сетевой сбой, отказ соединения, валидация 400). |
| **2** | `ARG_ERROR` | Неверные параметры командной строки, неизвестная команда или отсутствует обязательный аргумент. |
| **3** | `UNAUTHORIZED` | Требуется авторизация (HTTP 401: отсутствует, недействителен или истек токен / API-ключ). |
| **4** | `FORBIDDEN` | Недостаточно прав доступа к запрошенному ресурсу (HTTP 403 Forbidden). |
| **5** | `NOT_FOUND` | Запрошенный ресурс (приложение, лицензия, релиз) не найден (HTTP 404). |

---

## Справочник команд

### 1. Авторизация

#### `unoauth login`
Вход в учетную запись разработчика.

```bash
# Интерактивный вход (логин и скрытый ввод пароля):
unoauth login

# Передача учетных данных через флаги (удобно для CI/CD):
unoauth login --username developer@company.com --password "SecurePass123!"

# Вход по готовому токену:
unoauth login --token "eyJhbGciOi..."

# Вход по статическому API-ключу разработчика:
unoauth login --api-key "uno_live_sec_abc123"

# Вывод результата авторизации в формате JSON:
unoauth login --username dev --password pass --json
```

#### `unoauth logout`
Завершение сессии и удаление токенов с локальной машины.
```bash
unoauth logout
```

---

### 2. Приложения

#### `unoauth app list`
Просмотр списка зарегистрированных приложений.

```bash
# В виде форматированной ASCII таблицы:
unoauth app list

# Фильтрация по поисковой строке:
unoauth app list --search "Desktop"

# Вывод в формате JSON:
unoauth app list --json
```

#### `unoauth app create <название>`
Регистрация нового защищаемого приложения.

```bash
unoauth app create "CyberShield Guard" --platform "Windows / Linux" --version "v1.0.0"

# С кратким описанием и slug:
unoauth app create "Mobile Authenticator" --platform "Android" --version "2.1.0" --desc "TOTP client"
```

#### `unoauth app delete <id>`
Удаление приложения по его идентификатору.

```bash
unoauth app delete app-a1b2c3d4
```

---

### 3. Лицензии

#### `unoauth license list`
Список лицензий с данными о клиенте, статусе, устройствах и датах окончания.

```bash
# Все лицензии:
unoauth license list

# Лицензии определенного приложения:
unoauth license list --app app-a1b2c3d4

# Машинный вывод для парсинга:
unoauth license list --json
```

#### `unoauth license create`
Генерация нового лицензионного ключа.

```bash
# Базовый выпуск на 30 дней и 1 устройство:
unoauth license create --app app-a1b2c3d4

# Расширенные параметры:
unoauth license create \
  --app app-a1b2c3d4 \
  --plan "Enterprise Tier" \
  --days 365 \
  --devices 5 \
  --customer "Acme Corp Ltd" \
  --notes "Invoice #8849"
```

#### `unoauth license revoke <id|ключ>`
Немедленный отзыв лицензии (по ID или серийному номеру ключа).

```bash
# Отзыв по ключу:
unoauth license revoke UNO-7905-2D22-C1F4-44F4

# Отзыв по внутреннему ID:
unoauth license revoke lic_0987654321
```

#### `unoauth license extend <id|ключ>`
Продление срока действия лицензии на указанное количество дней.

```bash
unoauth license extend UNO-7905-2D22-C1F4-44F4 --days 90
```

---

### 4. Релизы

#### `unoauth release list`
Список версий и дистрибутивов приложений с хэш-суммами и статистикой загрузок.

```bash
unoauth release list

# Релизы конкретного приложения:
unoauth release list --app app-a1b2c3d4
```

#### `unoauth release create`
Создание нового релиза (по умолчанию статус `draft`).

```bash
unoauth release create \
  --app app-a1b2c3d4 \
  --version "v2.5.0" \
  --checksum "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855" \
  --size "34.2 MB"
```

#### `unoauth release publish <id>`
Публикация подготовленного релиза (перевод статуса в `published`).

```bash
unoauth release publish rel_a1b2c3d4
```

---

### 5. Вебхуки

#### `unoauth webhook list`
Просмотр настроенных Webhook эндпоинтов и подписок на системные события.

```bash
unoauth webhook list
```

#### `unoauth webhook test <id>`
Отправка тестового события проверки связи на указанный Webhook эндпоинт.

```bash
unoauth webhook test whk_fedcba9876
```

---

### 6. Журнал аудита

#### `unoauth logs`
Просмотр записей журнала аудита безопасности разработчика (входы, генерация ключей, изменения приложений).

```bash
# Последние 25 записей:
unoauth logs

# Вывод 50 последних записей с фильтром по типу события:
unoauth logs --limit 50 --type "license.created"

# Получение сырых логов в JSON:
unoauth logs --json
```

---

## Примеры автоматизации и CI/CD

### 1. Автоматический релиз в GitHub Actions
```yaml
name: UnoAuth Release CI

on:
  push:
    tags:
      - 'v*'

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22

      - name: Install UnoAuth CLI
        run: npm link

      - name: Build and Package Binaries
        run: |
          npm run build
          # Считаем SHA-256 артефакта
          CHECKSUM=$(sha256sum dist/app.bin | cut -d ' ' -f 1)
          echo "CHECKSUM=sha256:$CHECKSUM" >> $GITHUB_ENV

      - name: Register & Publish UnoAuth Release
        env:
          UNAUTH_API_URL: ${{ secrets.UNAUTH_API_URL }}
          UNAUTH_API_KEY: ${{ secrets.UNAUTH_API_KEY }}
        run: |
          VERSION=${GITHUB_REF#refs/tags/}
          
          # Создаем релиз в черновиках и парсим ID с помощью jq
          RELEASE_ID=$(unoauth release create \
            --app "${{ secrets.UNAUTH_APP_ID }}" \
            --version "$VERSION" \
            --checksum "$CHECKSUM" \
            --json | jq -r '.release.id')

          echo "Created Release ID: $RELEASE_ID"

          # Публикуем релиз для пользователей
          unoauth release publish "$RELEASE_ID"
```

### 2. Скрипт выдачи лицензии после оплаты (Bash)
```bash
#!/usr/bin/env bash
set -euo pipefail

CUSTOMER_EMAIL="$1"
PLAN_NAME="$2"

# Генерация лицензии и сохранение ключа
LICENSE_DATA=$(unoauth license create \
  --app "app_production" \
  --customer "$CUSTOMER_EMAIL" \
  --plan "$PLAN_NAME" \
  --days 365 \
  --json)

LICENSE_KEY=$(echo "$LICENSE_DATA" | jq -r '.license.key')
EXPIRES_AT=$(echo "$LICENSE_DATA" | jq -r '.license.expires_at')

echo "Generated Key: $LICENSE_KEY (Valid until: $EXPIRES_AT)"
```

### 3. Проверка статуса авторизации с кодом выхода
```bash
#!/usr/bin/env bash
if unoauth app list >/dev/null 2>&1; then
  echo "Сессия активна."
else
  EXIT_CODE=$?
  if [ $EXIT_CODE -eq 3 ]; then
    echo "Ошибка: требуется авторизация. Выполните 'unoauth login'."
  else
    echo "Ошибка подключения к серверу (Exit Code: $EXIT_CODE)."
  fi
  exit $EXIT_CODE
fi
```
