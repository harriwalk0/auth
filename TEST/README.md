# Java code protection testing (UnoAuth Shield)

This folder contains a real-world example of Java software protection integration with the platform **UnoAuth**.

## Files
- `unoauth/security/UnoShield.java` — SDK protection core (Anti-Debug, hardware HWID binding, cloud validation, Heartbeat Killswitch).
- `EnterpriseSecretApp.java` — Protected program with a valuable algorithm.
- `compile.bat` — Building the classes with `javac`.
- `run.bat` — Running the application.
- `test_anti_debug.bat` — Debugger interception test: instant blocking when a JDWP agent is detected.
- `test_invalid_key.bat` — Cloud validation test: refusal with an incident recorded in the Live Audit Log.

## How to test

1. **Make sure the UnoAuth server is running** (`npm start` at http://localhost:3000).
2. Run `compile.bat` to compile the classes.
3. In UnoAuth Studio (http://localhost:3000/dashboard.html):
   - Open **Applications** -> create an application with the slug `enterprise-java-core` (or it will be created automatically).
   - Open **Licenses** -> generate a licence key.
4. Run `run.bat <YOUR_KEY>`.
   - The program binds to your PC.
   - In the dashboard, on the tabs **Licenses** and **Devices** your HWID and online status will appear!
5. Try revoking the key in the dashboard (**Revoke**) while the program is running — after 10 seconds the background Heartbeat detects the revocation and kills the program!)
