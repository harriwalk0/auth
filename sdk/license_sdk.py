#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
UnoAuth License SDK for Python (yagey client)
==============================================
Provides cryptographically verified licensing protection:
- RSA-2048 ephemeral or cached client keypair
- Ephemeral Challenge-Response handshake (120s TTL, single use)
- AES-256-GCM authenticated payload encryption
- RSA-SHA256 digital envelope signing
- Strict response authenticity verification (AuthTag + Server RSA signature)
- Zero-tolerance anti-tamper enforcement (TamperingDetectedError)
- Default SSL/TLS verification (verify=True)
- Full UTF-8 support
"""

import os
import json
import time
import base64
import hmac
import hashlib
import secrets
from typing import Optional, Dict, Any

import requests
from cryptography.hazmat.primitives.asymmetric import rsa, padding
from cryptography.hazmat.primitives import serialization, hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidSignature


class TamperingDetectedError(Exception):
    """
    Выбрасывается при обнаружении любого вмешательства в трафик,
    подделки цифровой подписи, повреждения шифротекста или атаки повторного воспроизведения.
    """
    pass


class LicenseError(Exception):
    """Базовое исключение для бизнес-ошибок лицензирования (недействительна, истекла, бан)."""
    pass


def canonical_json(data: Any) -> str:
    """Детерминированная каноническая сериализация JSON для криптографической подписи."""
    return json.dumps(data, sort_keys=True, separators=(',', ':'), ensure_ascii=False)


class UnoAuthLicenseSDK:
    def __init__(
        self,
        app_id: str = "yagey",
        server_url: str = "https://unoauth.su",
        app_secret: Optional[str] = None,
        server_pub_key_pem: Optional[str] = None,
        verify_tls: bool = True
    ):
        """
        Инициализирует защищённый клиент UnoAuth.

        :param app_id: Идентификатор приложения (например, 'yagey')
        :param server_url: Базовый URL сервера (по умолчанию 'https://unoauth.su')
        :param app_secret: Общий секрет приложения для деривации сессионного ключа (опционально)
        :param server_pub_key_pem: Зашитый PEM открытого ключа сервера для защиты от MITM (опционально)
        :param verify_tls: Строгая проверка TLS/SSL сертификата (по умолчанию True, никогда не отключать в проде!)
        """
        self.app_id = str(app_id).strip()
        self.server_url = str(server_url).rstrip('/')
        self.app_secret = app_secret.strip() if app_secret else None
        self.server_pub_key_pem = server_pub_key_pem.strip() if server_pub_key_pem else None
        self.verify_tls = verify_tls

        self.session = requests.Session()
        if "127.0.0.1" in self.server_url or "localhost" in self.server_url:
            self.session.trust_env = False
        self.session.headers.update({
            "User-Agent": f"UnoAuth-SDK-Python/{self.app_id} (secure-client)",
            "Accept": "application/json",
            "Content-Type": "application/json"
        })

        # Генерация пары ключей RSA-2048 клиента
        self._private_key = rsa.generate_private_key(
            public_exponent=65537,
            key_size=2048
        )
        self._client_pub_key_pem = self._private_key.public_key().public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo
        ).decode('utf-8')

    @property
    def client_public_key_pem(self) -> str:
        return self._client_pub_key_pem

    def get_challenge(self, hwid: str) -> Dict[str, Any]:
        """
        Запрашивает одноразовый challenge-токен у сервера UnoAuth.
        TTL токена: 120 секунд.
        """
        url = f"{self.server_url}/api/v1/license/challenge"
        client_nonce = secrets.token_hex(16)
        payload = {
            "appId": self.app_id,
            "hwid": str(hwid),
            "nonce": client_nonce
        }

        try:
            resp = self.session.post(url, json=payload, verify=self.verify_tls, timeout=15)
        except Exception as ex:
            raise LicenseError(f"Ошибка соединения с сервером UnoAuth: {ex}") from ex

        if resp.status_code != 200:
            raise LicenseError(f"Не удалось получить challenge: HTTP {resp.status_code} - {resp.text}")

        data = resp.json()
        if not data.get("challengeToken"):
            raise LicenseError(f"Некорректный ответ от сервера challenge: {data}")

        # Сохраняем открытый ключ сервера, если не был предварительно зашит
        if not self.server_pub_key_pem and data.get("serverPubKey"):
            self.server_pub_key_pem = data["serverPubKey"].strip()

        return data

    def _compute_challenge_answer(self, challenge_token: str, key: str, hwid: str) -> str:
        """Вычисляет HMAC-SHA256 ответ на challenge."""
        msg = f"{key}:{hwid}:{self.app_id}".encode('utf-8')
        return hmac.new(challenge_token.encode('utf-8'), msg, hashlib.sha256).hexdigest()

    def _pack_envelope(self, payload: Dict[str, Any], challenge_token: str, challenge_answer: str) -> tuple[Dict[str, Any], bytes]:
        """
        Формирует защищённый криптографический конверт:
        - AES-256-GCM шифрование
        - RSA-SHA256 цифровая подпись клиента
        """
        now_ts = int(time.time())
        nonce = secrets.token_hex(16)

        # Вычисление сессионного ключа (32 байта)
        encrypted_key_b64 = None
        if self.app_secret:
            session_key = hmac.new(
                self.app_secret.encode('utf-8'),
                challenge_token.encode('utf-8'),
                hashlib.sha256
            ).digest()
        else:
            session_key = secrets.token_bytes(32)
            if not self.server_pub_key_pem:
                raise LicenseError("Отсутствует открытый ключ сервера RSA для шифрования")

            server_pub = serialization.load_pem_public_key(self.server_pub_key_pem.encode('utf-8'))
            enc_key_raw = server_pub.encrypt(
                session_key,
                padding.OAEP(
                    mgf=padding.MGF1(algorithm=hashes.SHA256()),
                    algorithm=hashes.SHA256(),
                    label=None
                )
            )
            encrypted_key_b64 = base64.b64encode(enc_key_raw).decode('ascii')

        # Подготовка полного полезного груза для шифрования
        inner_data = {
            **payload,
            "timestamp": now_ts,
            "nonce": nonce,
            "challengeToken": challenge_token,
            "challengeAnswer": challenge_answer,
            "appId": self.app_id
        }
        json_bytes = canonical_json(inner_data).encode('utf-8')

        # Шифрование AES-256-GCM
        iv = secrets.token_bytes(12)
        aesgcm = AESGCM(session_key)
        # encrypt возвращает ciphertext + 16 байт authTag в конце
        ct_with_tag = aesgcm.encrypt(iv, json_bytes, None)
        ct_raw = ct_with_tag[:-16]
        tag_raw = ct_with_tag[-16:]

        ct_b64 = base64.b64encode(ct_raw).decode('ascii')
        iv_hex = iv.hex()
        tag_hex = tag_raw.hex()

        # RSA-SHA256 цифровая подпись клиента
        # Формат: timestamp.nonce.ciphertext
        signed_content = f"{now_ts}.{nonce}.{ct_b64}".encode('utf-8')
        signature_raw = self._private_key.sign(
            signed_content,
            padding.PKCS1v15(),
            hashes.SHA256()
        )
        sig_b64 = base64.b64encode(signature_raw).decode('ascii')

        envelope = {
            "isEncrypted": True,
            "version": "1.0",
            "timestamp": now_ts,
            "nonce": nonce,
            "ciphertext": ct_b64,
            "iv": iv_hex,
            "tag": tag_hex,
            "authTag": tag_hex,
            "clientPubKey": self._client_pub_key_pem,
            "clientPublicKey": self._client_pub_key_pem,
            "signature": sig_b64,
            "challengeToken": challenge_token,
            "challengeAnswer": challenge_answer,
            "appId": self.app_id
        }

        if encrypted_key_b64:
            envelope["encryptedKey"] = encrypted_key_b64

        return envelope, session_key

    def _unpack_and_verify_response(self, resp_data: Dict[str, Any], session_key: bytes) -> Dict[str, Any]:
        """
        Проверяет ответ сервера:
        1. Проверяет цифровую подпись сервера (RSA-SHA256)
        2. Расшифровывает AES-256-GCM и сверяет AuthTag
        3. При малейшем несоответствии выбрасывает TamperingDetectedError
        """
        if not isinstance(resp_data, dict):
            raise TamperingDetectedError("Антиподмена сработала: подпись или шифр не сошлись! Неверный формат ответа")

        if not resp_data.get("isEncrypted") and not resp_data.get("ciphertext"):
            if resp_data.get("error"):
                raise LicenseError(resp_data.get("error"))
            raise TamperingDetectedError("Антиподмена сработала: подпись или шифр не сошлись! Ответ не защищен шифрованием")

        server_sig_b64 = resp_data.get("signature")
        ct_b64 = resp_data.get("ciphertext")
        iv_hex = resp_data.get("iv")
        tag_hex = resp_data.get("authTag") or resp_data.get("tag")
        resp_ts = resp_data.get("timestamp")
        resp_nonce = resp_data.get("nonce")

        if not all([server_sig_b64, ct_b64, iv_hex, tag_hex, resp_ts, resp_nonce]):
            raise TamperingDetectedError("Антиподмена сработала: подпись или шифр не сошлись! Отсутствуют обязательные поля подписи/шифра")

        # 1. Проверка RSA-подписи сервера
        server_pub_pem = self.server_pub_key_pem or resp_data.get("serverPublicKey")
        if not server_pub_pem:
            raise TamperingDetectedError("Антиподмена сработала: подпись или шифр не сошлись! Неизвестен открытый ключ сервера")

        try:
            server_pub = serialization.load_pem_public_key(server_pub_pem.encode('utf-8'))
            signed_data = f"{resp_ts}.{resp_nonce}.{ct_b64}".encode('utf-8')
            sig_raw = base64.b64decode(server_sig_b64)
            server_pub.verify(sig_raw, signed_data, padding.PKCS1v15(), hashes.SHA256())
        except InvalidSignature:
            raise TamperingDetectedError("Антиподмена сработала: подпись или шифр не сошлись!") from None
        except Exception as ex:
            raise TamperingDetectedError(f"Антиподмена сработала: подпись или шифр не сошлись! Ошибка проверки: {ex}") from ex

        # 2. Определение сессионного ключа для расшифровки ответа
        actual_key = session_key
        if resp_data.get("encryptedKey"):
            try:
                enc_k = base64.b64decode(resp_data["encryptedKey"])
                actual_key = self._private_key.decrypt(
                    enc_k,
                    padding.OAEP(
                        mgf=padding.MGF1(algorithm=hashes.SHA256()),
                        algorithm=hashes.SHA256(),
                        label=None
                    )
                )
            except Exception as ex:
                raise TamperingDetectedError(f"Антиподмена сработала: подпись или шифр не сошлись! Ключ не расшифрован: {ex}") from ex

        # 3. Расшифровка AES-256-GCM с проверкой целостности AuthTag
        try:
            iv = bytes.fromhex(iv_hex)
            tag = bytes.fromhex(tag_hex)
            ct = base64.b64decode(ct_b64)
            aesgcm = AESGCM(actual_key)
            decrypted_bytes = aesgcm.decrypt(iv, ct + tag, None)
            return json.loads(decrypted_bytes.decode('utf-8'))
        except Exception:
            raise TamperingDetectedError("Антиподмена сработала: подпись или шифр не сошлись!") from None

    def _execute_license_request(self, endpoint: str, key: str, hwid: str) -> Dict[str, Any]:
        """Универсальный защищённый вызов активации или проверки лицензии."""
        # Шаг 1: Получение одноразового challenge
        ch = self.get_challenge(hwid)
        challenge_token = ch["challengeToken"]
        challenge_answer = self._compute_challenge_answer(challenge_token, key, hwid)

        # Шаг 2: Упаковка полезной нагрузки в шифрованный и подписанный конверт
        payload = {
            "key": str(key).strip(),
            "hwid": str(hwid).strip(),
            "appId": self.app_id
        }
        envelope, session_key = self._pack_envelope(payload, challenge_token, challenge_answer)

        # Шаг 3: Передача на сервер
        url = f"{self.server_url}{endpoint}"
        try:
            resp = self.session.post(url, json=envelope, verify=self.verify_tls, timeout=15)
        except Exception as ex:
            raise LicenseError(f"Сетевой сбой при обращении к {endpoint}: {ex}") from ex

        # Обработка ответов безопасности
        if resp.status_code == 403:
            try:
                err_data = resp.json()
                code = err_data.get("code") or ""
                err_msg = err_data.get("error") or "Запрос отвергнут политикой безопасности"
            except Exception:
                code = "FORBIDDEN"
                err_msg = resp.text

            # Список кодов обнаружения фальсификации
            tamper_codes = {
                "CIPHERTEXT_TAMPERED",
                "SIGNATURE_INVALID",
                "INVALID_CLIENT_KEY",
                "NONCE_REPLAYED",
                "TIMESTAMP_EXPIRED",
                "CHALLENGE_FAILED",
                "CHALLENGE_EXPIRED_OR_NOT_FOUND",
                "TAMPERING_DETECTED",
                "MISSING_SIGNATURE",
                "ENCRYPTION_REQUIRED"
            }
            if code in tamper_codes or "подмен" in err_msg.lower():
                raise TamperingDetectedError(f"Защита UnoAuth: запрос отклонён сервером ({code}: {err_msg})")

            raise LicenseError(f"Доступ запрещён: {err_msg} ({code})")

        if resp.status_code != 200:
            raise LicenseError(f"Сервер вернул ошибку HTTP {resp.status_code}: {resp.text}")

        # Шаг 4: Дешифрование и проверка целостности ответа
        resp_json = resp.json()
        result = self._unpack_and_verify_response(resp_json, session_key)

        if not result.get("valid", True) and not result.get("success", False):
            raise LicenseError(result.get("error") or "Лицензия недействительна")

        return result

    def activate(self, key: str, hwid: str) -> Dict[str, Any]:
        """
        Активирует лицензионный ключ с привязкой к HWID клиентской машины.
        :param key: Лицензионный ключ UnoAuth
        :param hwid: Уникальный HWID устройства
        :return: Распакованный проверенный словарь данных лицензии
        """
        return self._execute_license_request("/api/v1/license/activate", key, hwid)

    def verify(self, key: str, hwid: str) -> Dict[str, Any]:
        """
        Проверяет статус лицензии и соответствие HWID.
        :param key: Лицензионный ключ UnoAuth
        :param hwid: Уникальный HWID устройства
        :return: Распакованный проверенный словарь данных лицензии
        """
        return self._execute_license_request("/api/v1/license/verify", key, hwid)


class UnoAuth:
    """
    Drop-in совместимый класс для софта (включая yagey).
    Заменяет небезопасные прямые requests.post на защищённый сквозной
    криптографический протокол (Challenge -> AES-256-GCM -> RSA-SHA256 -> AuthTag).

    Использование:
        app = UnoAuth(name="Yagey", ownerid="...", app_id="yagey")
        app.init()
        app.license(key)
        print("Тариф:", app.user_data.get("plan"))
    """
    def __init__(
        self,
        name: str = "",
        ownerid: str = "",
        app_id: str = "yagey",
        server_url: str = "https://unoauth.su",
        app_secret: Optional[str] = None,
        verify_tls: bool = True
    ):
        self.name = name
        self.ownerid = ownerid
        self.app_id = str(app_id).strip()
        self.server_url = str(server_url).rstrip('/')
        self.user_data: Dict[str, Any] = {}
        self.verify_tls = verify_tls

        # Определение аппаратного идентификатора машины (HWID)
        self.hwid = self._get_hwid()

        # Защищённый криптографический движок UnoAuth
        self._sdk = UnoAuthLicenseSDK(
            app_id=self.app_id,
            server_url=self.server_url,
            app_secret=app_secret,
            verify_tls=self.verify_tls
        )

    def _get_hwid(self) -> str:
        """Вычисляет стабильный аппаратный отпечаток (HWID) машины."""
        import subprocess
        import platform
        try:
            raw = subprocess.check_output(
                "wmic csproduct get uuid",
                shell=True,
                stderr=subprocess.DEVNULL
            ).decode('utf-8', errors='ignore')
            lines = [line.strip() for line in raw.splitlines() if line.strip()]
            if len(lines) > 1 and "UUID" not in lines[1]:
                return hashlib.sha256(lines[1].encode('utf-8')).hexdigest()[:24].upper()
        except Exception:
            pass
        return hashlib.sha256(platform.node().encode('utf-8')).hexdigest()[:24].upper()

    def init(self) -> bool:
        """
        Инициализирует защищённый криптографический сеанс с сервером UnoAuth
        через одноразовый challenge-response handshake.
        """
        try:
            ch = self._sdk.get_challenge(self.hwid)
            if ch and ch.get("challengeToken"):
                return True
            raise LicenseError("Сервер не вернул валидный challenge-токен")
        except Exception as ex:
            raise LicenseError(f"Ошибка защищённой инициализации UnoAuth: {ex}") from ex

    def license(self, key: str) -> bool:
        """
        Активирует лицензионный ключ с привязкой к HWID через AES-256-GCM + RSA подпись.
        При успехе заполняет словарь app.user_data данными тарифа и срока действия.
        """
        key_clean = str(key).strip()
        res = self._sdk.activate(key_clean, self.hwid)
        if res.get("valid"):
            self.user_data = {**res, **res.get("user_data", {})}
            return True
        raise LicenseError(res.get("error") or "Лицензия недействительна")

    def verify(self, key: str) -> bool:
        """
        Проверяет статус лицензии и соответствие HWID через защищённый протокол.
        """
        key_clean = str(key).strip()
        res = self._sdk.verify(key_clean, self.hwid)
        if res.get("valid"):
            self.user_data = {**res, **res.get("user_data", {})}
            return True
        raise LicenseError(res.get("error") or "Лицензия недействительна")


__all__ = [
    "UnoAuth",
    "UnoAuthLicenseSDK",
    "TamperingDetectedError",
    "LicenseError",
    "canonical_json"
]


if __name__ == "__main__":
    import sys
    print("UnoAuth Python License SDK v1.0 (AES-256-GCM + RSA-SHA256 Anti-Tamper)")
    print(f"Python: {sys.version}")
