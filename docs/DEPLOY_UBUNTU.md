# Руководство по переносу и развертыванию на Ubuntu 22.04 LTS

В данном руководстве описаны все шаги и команды для переноса и запуска проекта **UnoAuth** на сервере с операционной системой **Ubuntu 22.04 LTS**.

---

## ⚡ Важное техническое требование
В проекте используется встроенная в Node.js база данных SQLite (`node:sqlite`), которая появилась в **Node.js v22.5.0+**. 
> ⚠️ **Не устанавливайте Node.js через обычный `apt install nodejs`**, так как стандартный репозиторий Ubuntu 22.04 содержит старую версию Node.js, на которой `node:sqlite` работать не будет. Требуется **Node.js 22 LTS** (команды для правильной установки приведены ниже).

---

## Вариант 1: Быстрая автоматическая установка (1 команда)

Если вы уже скопировали файлы проекта на сервер, запустите готовый скрипт автоматической установки, который выполнит все действия сам (установит Node.js 22, Nginx, UFW, настроит службу systemd и запустит проект):

```bash
sudo bash scripts/setup-ubuntu.sh
```

---

## Вариант 2: Пошаговая ручная установка

### Шаг 1. Подключение к серверу
Откройте PowerShell, Git Bash или терминал на вашем компьютере:
```bash
ssh root@IP_ВАШЕГО_СЕРВЕРА
```

---

### Шаг 2. Обновление пакетов сервера
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl wget git ufw nginx ca-certificates gnupg
```

---

### Шаг 3. Установка Node.js 22 LTS
Добавление официального репозитория NodeSource и установка:
```bash
# Добавление ключа и репозитория Node.js 22.x
sudo mkdir -p /etc/apt/keyrings
curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | sudo gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg --yes
echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" | sudo tee /etc/apt/sources.list.d/nodesource.list

# Установка
sudo apt update
sudo apt install -y nodejs

# Проверка версии (должна быть v22.x или выше)
node -v
```

---

### Шаг 4. Перенос файлов проекта на сервер

#### Способ A: Через Git (Рекомендуется)
Если проект загружен на GitHub / GitLab:
```bash
cd /var/www
git clone https://github.com/ВАШ_АККАУНТ/auth-main.git
cd /var/www/auth-main
```

#### Способ B: Прямое копирование с вашего компьютера через SCP
Выполните команду на **вашем компьютере** (в терминале Windows/PowerShell), находясь в папке с проектом:
```powershell
scp -r "c:\Users\MISHA LITVIN\Desktop\auth-main" root@IP_ВАШЕГО_СЕРВЕРА:/var/www/auth-main
```
*(Или воспользуйтесь графической программой **WinSCP** / **FileZilla**)*.

---

### Шаг 5. Настройка папки данных и `.env`
Перейдите в каталог проекта на сервере:
```bash
cd /var/www/auth-main

# Создание каталога базы данных
mkdir -p data
chmod 755 data

# Создание конфигурационного файла
cp .env.example .env

# Открытие файла для редактирования (по желанию)
nano .env
```
В файле `.env` настройте:
- `PORT=3000`
- `HOST=127.0.0.1`
- `APP_BASE_URL=https://ваш-домен.ru` (или `http://IP_СЕРВЕРА`)
- При необходимости укажите Telegram Token (`UNAUTH_TELEGRAM_BOT_TOKEN`).

---

### Шаг 6. Настройка автозапуска через Systemd

Создайте файл службы:
```bash
sudo cp scripts/unoauth.service /etc/systemd/system/unoauth.service
```
*(Если ваш проект расположен не в `/var/www/auth-main`, откройте `nano /etc/systemd/system/unoauth.service` и укажите актуальный путь в `WorkingDirectory`)*.

Активация и запуск службы:
```bash
# Перезагрузка конфигурации systemd
sudo systemctl daemon-reload

# Включение автозапуска при старте сервера
sudo systemctl enable unoauth

# Запуск службы
sudo systemctl start unoauth

# Проверка статуса
sudo systemctl status unoauth
```

---

### Шаг 7. Настройка Nginx (Reverse Proxy)

Скопируйте конфигурацию Nginx:
```bash
sudo cp nginx/unoauth.conf /etc/nginx/sites-available/unoauth.conf

# Активация сайта
sudo ln -sf /etc/nginx/sites-available/unoauth.conf /etc/nginx/sites-enabled/unoauth.conf

# Удаление дефолтной страницы Nginx
sudo rm -f /etc/nginx/sites-enabled/default

# Проверка корректности синтаксиса
sudo nginx -t

# Применение конфигурации
sudo systemctl reload nginx
```

---

### Шаг 8. Настройка фаервола (UFW)
```bash
# Разрешаем SSH (обязательно первым делом!)
sudo ufw allow 22/tcp

# Разрешаем трафик HTTP и HTTPS
sudo ufw allow 'Nginx Full'

# Включаем фаервол
sudo ufw --force enable

# Проверка статуса
sudo ufw status
```

---

### Шаг 9. Бесплатный SSL-сертификат (HTTPS через Let's Encrypt)
Если у вас есть домен, направленный на IP вашего сервера:
```bash
# Установка Certbot
sudo apt install -y certbot python3-certbot-nginx

# Выпуск и автоматическая привязка SSL-сертификата
sudo certbot --nginx -d ваш-домен.com -d www.ваш-домен.com
```
Certbot автоматически настроит защищенный протокол HTTPS и настроит автопродление сертификата.

---

## Вариант 3: Запуск через Docker и Docker Compose

Если вы предпочитаете контейнеризацию:

```bash
# 1. Установка Docker и Docker Compose
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# 2. Переход в каталог проекта
cd /var/www/auth-main

# 3. Запуск контейнера в фоновом режиме
sudo docker compose up -d --build

# 4. Просмотр логов
sudo docker compose logs -f
```

---

## Полезные команды для управления на сервере

| Действие | Команда |
|---|---|
| **Посмотреть живые логи** | `sudo journalctl -u unoauth -f` |
| **Перезапустить сервер** | `sudo systemctl restart unoauth` |
| **Остановить сервер** | `sudo systemctl stop unoauth` |
| **Проверить статус работы** | `sudo systemctl status unoauth` |
| **Перезагрузить Nginx** | `sudo systemctl reload nginx` |
| **Сделать бэкап базы данных** | `cp /var/www/auth-main/data/unoauth.db /var/www/auth-main/data/backup_$(date +%F).db` |
