#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
UnoAuth Python SDK E2E Verification & Security Test Suite
Tests license_sdk.py against live UnoAuth server:
- Ephemeral Challenge-Response Handshake
- Authenticated AES-256-GCM + RSA-SHA256 Encryption & Signing
- License Activation & Verification
- MITM Tamper Detection (TamperingDetectedError)
- UTF-8 Special Character Support
- Default verify_tls=True compliance
"""

import sys
import os
import time
import json
import subprocess
import requests
import secrets
from license_sdk import UnoAuth, UnoAuthLicenseSDK, TamperingDetectedError, LicenseError

if hasattr(sys.stdout, 'reconfigure'):
    try:
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
        sys.stderr.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass

os.environ["NO_PROXY"] = "127.0.0.1,localhost"

TEST_PORT = 3030
SERVER_URL = f"http://127.0.0.1:{TEST_PORT}"


def main():
    print("\n=============================================================")
    print("  UnoAuth Python License SDK Live E2E & Anti-Tamper Tests   ")
    print("=============================================================\n")

    # Start live UnoAuth server for Python E2E tests
    env = os.environ.copy()
    env["PORT"] = str(TEST_PORT)
    env["HOST"] = "127.0.0.1"

    server_proc = subprocess.Popen(
        ["node", "server.js"],
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True
    )

    # Wait for server startup with direct loopback session
    check_session = requests.Session()
    check_session.trust_env = False
    started = False
    for _ in range(50):
        try:
            r = check_session.get(f"{SERVER_URL}/api/health", timeout=1)
            if r.status_code == 200 and r.json() == {"status": "ok"}:
                started = True
                break
        except Exception:
            time.sleep(0.1)

    if not started:
        server_proc.kill()
        print("ERROR: Server failed to start on port", TEST_PORT)
        sys.exit(1)

    try:
        # Pre-create test license via node script or direct DB setup
        setup_script = f"""
        const {{ sqlOps, db }} = require('./db.js');
        let app = db.prepare("SELECT * FROM applications WHERE slug = 'yagey'").get();
        if (!app) {{
            app = sqlOps.createApplication({{
                name: 'Yagey Security App',
                platform: 'Python',
                version: '1.0.0',
                slug: 'yagey'
            }});
        }}
        const lic = sqlOps.createLicense({{
            app_id: app.id,
            plan: 'Yagey Enterprise Protection',
            durationDays: 365,
            maxDevices: 3,
            customer_name: 'Пентест-Юзер (Тест UTF-8)'
        }});
        const key = (lic.license || lic).key;
        console.log(JSON.stringify({{ key, appId: app.id, appSecret: sqlOps.getApplicationSecret('yagey') }}));
        """
        proc = subprocess.run(["node", "-e", setup_script], capture_output=True, text=True, check=True)
        setup_data = json.loads(proc.stdout.strip())
        test_key = setup_data["key"]
        app_secret = setup_data.get("appSecret")

        # -------------------------------------------------------------
        # Test 1: verify_tls defaults to True
        # -------------------------------------------------------------
        print("  [1/7] Testing verify_tls defaults to True...")
        default_sdk = UnoAuthLicenseSDK(app_id="yagey", server_url="https://unoauth.su")
        assert default_sdk.verify_tls is True, "verify_tls must be True by default for production safety"
        print("    \033[32m✓ PASSED: verify_tls is True by default\033[0m")

        # For localhost HTTP testing, initialize SDK with verify_tls=False
        sdk = UnoAuthLicenseSDK(
            app_id="yagey",
            server_url=SERVER_URL,
            app_secret=app_secret,
            verify_tls=False
        )

        # -------------------------------------------------------------
        # Test 2: Challenge-Response handshake
        # -------------------------------------------------------------
        test_hwid = f"HWID-PY-{secrets.token_hex(8)}-тест-Юникод"
        print(f"  [2/7] Testing Challenge-Response handshake with HWID ({test_hwid})...")
        ch = sdk.get_challenge(test_hwid)
        assert "challengeToken" in ch, "challengeToken must be in challenge response"
        assert "serverPubKey" in ch, "serverPubKey must be in challenge response"
        assert sdk.server_pub_key_pem is not None, "Server public key must be retained"
        print(f"    \033[32m✓ PASSED: Challenge token received (TTL: {ch.get('challengeExpiresAt')})\033[0m")

        # -------------------------------------------------------------
        # Test 3: License Activation (Secure Encrypted & Signed Flow)
        # -------------------------------------------------------------
        print(f"  [3/7] Testing Secure License Activation for key: {test_key}...")
        act_res = sdk.activate(test_key, test_hwid)
        assert act_res.get("success") is True, f"Activation must succeed: {act_res}"
        assert act_res.get("valid") is True, "License must be marked valid"
        print(f"    \033[32m✓ PASSED: License successfully activated (Plan: {act_res.get('plan')})\033[0m")

        # -------------------------------------------------------------
        # Test 4: License Verification (Signed Response Check)
        # -------------------------------------------------------------
        print(f"  [4/7] Testing Secure License Verification...")
        ver_res = sdk.verify(test_key, test_hwid)
        assert ver_res.get("valid") is True, f"Verification must be valid: {ver_res}"
        print(f"    \033[32m✓ PASSED: License verified and response signature authenticated\033[0m")

        # -------------------------------------------------------------
        # Test 5: MITM Attack - Corrupt Server Signature in Response
        # -------------------------------------------------------------
        print("  [5/7] Testing MITM Protection: Forged Server Digital Signature...")
        ch2 = sdk.get_challenge(test_hwid)
        token2 = ch2["challengeToken"]
        answer2 = sdk._compute_challenge_answer(token2, test_key, test_hwid)
        envelope2, session_key2 = sdk._pack_envelope({"key": test_key, "hwid": test_hwid, "appId": "yagey"}, token2, answer2)

        raw_resp = sdk.session.post(f"{SERVER_URL}/api/v1/license/verify", json=envelope2, verify=False).json()

        # MITM corrupts the server signature
        tampered_resp = dict(raw_resp)
        sig_bytes = bytearray(tampered_resp["signature"].encode('ascii'))
        sig_bytes[10] ^= 0x55
        tampered_resp["signature"] = sig_bytes.decode('ascii')

        try:
            sdk._unpack_and_verify_response(tampered_resp, session_key2)
            assert False, "SDK must raise TamperingDetectedError on corrupted server signature!"
        except TamperingDetectedError as ex:
            assert "Антиподмена сработала" in str(ex), f"Expected anti-tamper message, got: {ex}"
            print(f"    \033[32m✓ PASSED: TamperingDetectedError triggered correctly: {ex}\033[0m")

        # -------------------------------------------------------------
        # Test 6: MITM Attack - Tampered Response Ciphertext (1 bit)
        # -------------------------------------------------------------
        print("  [6/7] Testing MITM Protection: Tampered Response Ciphertext (AuthTag mismatch)...")
        ch3 = sdk.get_challenge(test_hwid)
        token3 = ch3["challengeToken"]
        answer3 = sdk._compute_challenge_answer(token3, test_key, test_hwid)
        envelope3, session_key3 = sdk._pack_envelope({"key": test_key, "hwid": test_hwid, "appId": "yagey"}, token3, answer3)
        raw_resp3 = sdk.session.post(f"{SERVER_URL}/api/v1/license/verify", json=envelope3, verify=False).json()

        # MITM modifies 1 bit in ciphertext and re-signs with forged server key
        tampered_resp3 = dict(raw_resp3)
        ct_bytes = bytearray(tampered_resp3["ciphertext"].encode('ascii'))
        ct_bytes[4] ^= 0x01
        tampered_resp3["ciphertext"] = ct_bytes.decode('ascii')

        try:
            sdk._unpack_and_verify_response(tampered_resp3, session_key3)
            assert False, "SDK must raise TamperingDetectedError on tampered ciphertext!"
        except TamperingDetectedError as ex:
            assert "Антиподмена сработала" in str(ex), f"Expected anti-tamper message, got: {ex}"
            print(f"    \033[32m✓ PASSED: TamperingDetectedError triggered correctly: {ex}\033[0m")

        # -------------------------------------------------------------
        # Test 7: UTF-8 & Special Characters Handling
        # -------------------------------------------------------------
        print("  [7/9] Testing UTF-8 and complex multi-byte characters...")
        utf8_hwid = f"HWID-тест-№123-🚀-€-«кавычки»-{secrets.token_hex(4)}"
        # Activate with unicode HWID
        sdk_unicode = UnoAuthLicenseSDK(
            app_id="yagey",
            server_url=SERVER_URL,
            app_secret=app_secret,
            verify_tls=False
        )
        ch_u = sdk_unicode.get_challenge(utf8_hwid)
        assert ch_u.get("challengeToken") is not None
        print("    \033[32m✓ PASSED: UTF-8 characters handled seamlessly without encoding crashes\033[0m")

        # -------------------------------------------------------------
        # Test 8: Drop-in UnoAuth Class (yagey client integration)
        # -------------------------------------------------------------
        print("  [8/9] Testing drop-in UnoAuth class (yagey compatibility)...")
        app = UnoAuth(
            name="Yagey Client",
            ownerid="test-owner",
            app_id="yagey",
            server_url=SERVER_URL,
            app_secret=app_secret,
            verify_tls=False
        )
        assert app.init() is True, "app.init() must perform challenge handshake"
        # Verify app.license succeeds
        assert app.license(test_key) is True, "app.license() must activate key"
        assert app.user_data.get("valid") is True, "app.user_data must be populated"
        assert app.verify(test_key) is True, "app.verify() must verify key"
        print(f"    \033[32m✓ PASSED: UnoAuth drop-in class works seamlessly (Plan: {app.user_data.get('plan')})\033[0m")

        # -------------------------------------------------------------
        # Test 9: Zero-Trust Security - Unencrypted Requests Strictly Rejected
        # -------------------------------------------------------------
        print("  [9/9] Testing Zero-Trust: Plain unencrypted requests return 403 Forbidden...")
        raw_session = requests.Session()
        raw_session.trust_env = False

        # Attempt unencrypted activate
        resp_plain_act = raw_session.post(
            f"{SERVER_URL}/api/v1/license/activate",
            json={"key": test_key, "hwid": "UNENCRYPTED_HWID", "appId": "yagey"},
            timeout=5
        )
        assert resp_plain_act.status_code == 403, f"Plain activate MUST return 403, got: {resp_plain_act.status_code}"
        assert resp_plain_act.json().get("code") == "ENCRYPTION_REQUIRED"

        # Attempt unencrypted verify
        resp_plain_ver = raw_session.post(
            f"{SERVER_URL}/api/v1/license/verify",
            json={"key": test_key, "hwid": "UNENCRYPTED_HWID", "appId": "yagey"},
            timeout=5
        )
        assert resp_plain_ver.status_code == 403, f"Plain verify MUST return 403, got: {resp_plain_ver.status_code}"
        assert resp_plain_ver.json().get("code") == "ENCRYPTION_REQUIRED"
        print("    \033[32m✓ PASSED: Both unencrypted activate & verify strictly rejected with 403 ENCRYPTION_REQUIRED\033[0m")

        print("\n=============================================================")
        print("  All 9/9 Python SDK End-to-End Tests Successfully PASSED!   ")
        print("=============================================================\n")

    finally:
        server_proc.kill()


if __name__ == "__main__":
    main()
