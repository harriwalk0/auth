import unoauth.security.UnoShield;
import java.util.Scanner;

public class EnterpriseSecretApp {

    public static final String APP_SLUG = "enterprise-java-core";

    public static void main(String[] args) {
        System.out.println("======================================================================");
        System.out.println("   \u001B[34mUnoAuth Shield Protected Application\u001B[0m (Java Edition)");
        System.out.println("   Product: Enterprise Secret Financial Engine v3.2");
        System.out.println("======================================================================\n");

        String licenseKey = null;
        if (args.length > 0 && !args[0].trim().isEmpty()) {
            licenseKey = args[0].trim();
            System.out.println("[Input] Licence key supplied through the arguments: " + licenseKey);
        } else {
            System.out.print("[Input] Enter your UnoAuth licence key (for example UNO-XXXX-XXXX-XXXX): ");
            Scanner scanner = new Scanner(System.in);
            if (scanner.hasNextLine()) {
                licenseKey = scanner.nextLine().trim();
            }
        }

        try {

            UnoShield.LicenseSession session = UnoShield.protect(APP_SLUG, licenseKey);

            System.out.println("\n\u001B[32m======================================================================\u001B[0m");
            System.out.println("\u001B[32m[✓ AUTHORISATION SUCCESSFUL]\u001B[0m Access to the protected module granted!");
            System.out.println(" - Application:  " + session.appName);
            System.out.println(" - Plan:         " + session.plan);
            System.out.println(" - Valid until: " + session.expiresAt);
            System.out.println(" - Bound HWID: " + session.hwid);
            System.out.println("\u001B[32m======================================================================\u001B[0m\n");

            executeProprietaryAlgorithm();

        } catch (SecurityException se) {
            System.err.println("\n\u001B[31m[ACCESS BLOCKED BY UNOSHIELD]\u001B[0m");
            System.err.println("Reason: " + se.getMessage());
            System.err.println("The incident has been recorded in the UnoAuth Studio security log.\n");
            System.exit(1);
        }
    }

    private static void executeProprietaryAlgorithm() {
        System.out.println("\u001B[33m[Secret module]\u001B[0m Decrypting the protected payload and starting the computation...");

        for (int round = 1; round <= 30; round++) {
            double simulatedYield = 42.15 + (Math.random() * 8.4);
            System.out.printf("[Iteration %02d] Market analysis: Trade confirmed. Return: +%.2f%% | Heartbeat: OK\n", round, simulatedYield);
            try {
                Thread.sleep(1000);
            } catch (InterruptedException e) {
                break;
            }
        }

        System.out.println("\n\u001B[32m[Complete]\u001B[0m Computation completed successfully under UnoAuth protection.");
    }
}
