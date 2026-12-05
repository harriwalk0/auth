import unoauth.security.UnoShield;
import java.util.Scanner;

public class EnterpriseSecretApp {

    public static final String APP_SLUG = "enterprise-java-core";

    public static void main(String[] args) {
        System.out.println("======================================================================");
        System.out.println("   \u001B[34mUnoAuth Shield Protected Application\u001B[0m (Java Edition)");
        System.out.println("   Продукт: Enterprise Secret Financial Engine v3.2");
        System.out.println("======================================================================\n");

        String licenseKey = null;
        if (args.length > 0 && !args[0].trim().isEmpty()) {
            licenseKey = args[0].trim();
            System.out.println("[Ввод] Лицензионный ключ передан через аргументы: " + licenseKey);
        } else {
            System.out.print("[Ввод] Введите ваш лицензионный ключ UnoAuth (например UNO-XXXX-XXXX-XXXX): ");
            Scanner scanner = new Scanner(System.in);
            if (scanner.hasNextLine()) {
                licenseKey = scanner.nextLine().trim();
            }
        }

        try {

            UnoShield.LicenseSession session = UnoShield.protect(APP_SLUG, licenseKey);

            System.out.println("\n\u001B[32m======================================================================\u001B[0m");
            System.out.println("\u001B[32m[✓ АВТОРИЗАЦИЯ УСПЕШНА]\u001B[0m Доступ к защищенному модулю предоставлен!");
            System.out.println(" - Приложение:  " + session.appName);
            System.out.println(" - Тариф:       " + session.plan);
            System.out.println(" - Действует до:" + session.expiresAt);
            System.out.println(" - Привязан HWID:" + session.hwid);
            System.out.println("\u001B[32m======================================================================\u001B[0m\n");

            executeProprietaryAlgorithm();

        } catch (SecurityException se) {
            System.err.println("\n\u001B[31m[ДОСТУП ЗАБЛОКИРОВАН ЗАЩИТОЙ UNOSHIELD]\u001B[0m");
            System.err.println("Причина: " + se.getMessage());
            System.err.println("Инцидент зафиксирован в журнале безопасности UnoAuth Studio.\n");
            System.exit(1);
        }
    }

    private static void executeProprietaryAlgorithm() {
        System.out.println("\u001B[33m[Секретный модуль]\u001B[0m Расшифровка защищенного пейлоада и запуск вычислений...");

        for (int round = 1; round <= 30; round++) {
            double simulatedYield = 42.15 + (Math.random() * 8.4);
            System.out.printf("[Итерация %02d] Анализ рынка: Сделка подтверждена. Доходность: +%.2f%% | Heartbeat: OK\n", round, simulatedYield);
            try {
                Thread.sleep(1000);
            } catch (InterruptedException e) {
                break;
            }
        }

        System.out.println("\n\u001B[32m[Завершено]\u001B[0m Вычисления успешно выполнены под защитой UnoAuth.");
    }
}
