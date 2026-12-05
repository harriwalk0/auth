using System;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;

namespace UnoAuthLoader
{
    public partial class MainWindow : Window
    {
        private readonly UnoAuthClient _authClient;
        private bool _isBusy = false;

        public MainWindow()
        {
            InitializeComponent();

            // 1. Setup client
            _authClient = new UnoAuthClient(LoaderConfig.AppId, LoaderConfig.ServerUrl);

            // 2. Setup visual titles
            TxtTitleBarApp.Text = LoaderConfig.AppTitle;
            TxtTitleBarVersion.Text = $"v{LoaderConfig.Version}";
            TxtLoginHeader.Text = $"Добро пожаловать в {LoaderConfig.AppTitle}";
            TxtLoginSubtitle.Text = LoaderConfig.AppSubtitle;
            TxtBottomHWID.Text = $"HWID: {_authClient.HWID}";

            // 3. Start UnoShield if enabled
            if (LoaderConfig.EnableUnoShield)
            {
                UnoShield.Start();
            }

            // 4. Check for saved key and attempt auto-login
            Loaded += MainWindow_Loaded;
        }

        private async void MainWindow_Loaded(object sender, RoutedEventArgs e)
        {
            var savedKey = KeyStorage.LoadKey();
            if (!string.IsNullOrEmpty(savedKey))
            {
                TxtLicenseKey.Text = savedKey;
                ChkRememberKey.IsChecked = true;

                // Perform seamless auto-login
                await PerformLoginAsync(savedKey);
            }
        }

        // ====================================================================
        // Window Chrome & TitleBar Actions
        // ====================================================================
        private void TitleBar_MouseDown(object sender, MouseButtonEventArgs e)
        {
            if (e.ChangedButton == MouseButton.Left)
            {
                DragMove();
            }
        }

        private void BtnMinimize_Click(object sender, RoutedEventArgs e)
        {
            WindowState = WindowState.Minimized;
        }

        private void BtnClose_Click(object sender, RoutedEventArgs e)
        {
            UnoShield.Stop();
            Application.Current.Shutdown();
        }

        // ====================================================================
        // Authentication Actions
        // ====================================================================
        private async void BtnLogin_Click(object sender, RoutedEventArgs e)
        {
            string key = TxtLicenseKey.Text.Trim();
            if (string.IsNullOrEmpty(key))
            {
                ShowLoginError("Пожалуйста, введите лицензионный ключ");
                return;
            }

            await PerformLoginAsync(key);
        }

        private async Task PerformLoginAsync(string key)
        {
            if (_isBusy) return;
            _isBusy = true;

            BtnLogin.IsEnabled = false;
            BtnLogin.Content = "ПРОВЕРКА ЛИЦЕНЗИИ...";
            TxtLoginStatus.Visibility = Visibility.Collapsed;

            bool success = await _authClient.LoginAsync(key);

            if (success)
            {
                // Save key if requested
                if (ChkRememberKey.IsChecked == true)
                {
                    KeyStorage.SaveKey(key);
                }
                else
                {
                    KeyStorage.ClearKey();
                }

                // Switch to Dashboard
                SwitchToDashboard();
            }
            else
            {
                ShowLoginError(_authClient.LastError);
                BtnLogin.IsEnabled = true;
                BtnLogin.Content = "ВОЙТИ В СИСТЕМУ";
                _isBusy = false;
            }
        }

        private void ShowLoginError(string message)
        {
            TxtLoginStatus.Text = message;
            TxtLoginStatus.Foreground = (Brush)FindResource("DangerRed");
            TxtLoginStatus.Visibility = Visibility.Visible;
        }

        private void SwitchToDashboard()
        {
            GridLoginView.Visibility = Visibility.Collapsed;
            GridDashboardView.Visibility = Visibility.Visible;

            // Populate user info
            TxtDashAppName.Text = string.IsNullOrEmpty(_authClient.License.AppName) 
                ? LoaderConfig.AppTitle.ToUpperInvariant() 
                : _authClient.License.AppName.ToUpperInvariant();

            TxtDashPlan.Text = (_authClient.License.Plan ?? "PRO").ToUpperInvariant();
            TxtDashExpires.Text = _authClient.License.FormattedDaysLeft;

            // Mask license key for privacy: UNO-****-****-1234
            string fullKey = _authClient.License.Key ?? "";
            if (fullKey.Length > 8)
            {
                TxtDashKeyMasked.Text = fullKey.Substring(0, 4) + "-****-****-" + fullKey.Substring(fullKey.Length - 4);
            }
            else
            {
                TxtDashKeyMasked.Text = "UNO-PROTECTED";
            }

            // Render Product Cards
            RenderProductCards();

            // Background check for loader updates
            _ = CheckForUpdatesAsync();
        }

        private void RenderProductCards()
        {
            PanelProductsList.Children.Clear();

            foreach (var prod in LoaderConfig.AvailableProducts)
            {
                var card = CreateProductCard(prod);
                PanelProductsList.Children.Add(card);
            }
        }

        private Border CreateProductCard(ProductItem product)
        {
            var outerBezel = new Border
            {
                Background = (Brush)FindResource("SurfaceOuter"),
                BorderBrush = (Brush)FindResource("HairlineBorder"),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(6),
                Padding = new Thickness(2),
                Margin = new Thickness(0, 0, 0, 7)
            };

            var innerCard = new Border
            {
                Background = (Brush)FindResource("SurfaceInner"),
                BorderBrush = (Brush)FindResource("LightHairline"),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(4),
                Padding = new Thickness(14, 10, 14, 10)
            };

            var grid = new Grid();
            grid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            grid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            // Left Section: Title, Badges, Description, Features
            var leftStack = new StackPanel();

            var headerRow = new StackPanel { Orientation = Orientation.Horizontal, Margin = new Thickness(0, 0, 0, 4) };
            headerRow.Children.Add(new TextBlock
            {
                Text = product.Name.ToUpperInvariant(),
                FontFamily = (FontFamily)FindResource("CrovasFont"),
                FontSize = 13,
                FontWeight = FontWeights.Bold,
                Foreground = (Brush)FindResource("TextHighContrast"),
                Margin = new Thickness(0, 0, 8, 0)
            });

            // Version chip
            var verBorder = new Border
            {
                Background = new SolidColorBrush(Color.FromRgb(16, 18, 23)),
                BorderBrush = new SolidColorBrush(Color.FromRgb(30, 34, 43)),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(3),
                Padding = new Thickness(5, 1, 5, 1),
                Margin = new Thickness(0, 0, 8, 0)
            };
            verBorder.Child = new TextBlock
            {
                Text = product.Version,
                FontFamily = (FontFamily)FindResource("MonoFont"),
                FontSize = 9,
                Foreground = (Brush)FindResource("TextMedium")
            };
            headerRow.Children.Add(verBorder);

            // Status chip
            Color statusCol = Color.FromRgb(16, 185, 129); // Default green
            try
            {
                statusCol = (Color)ColorConverter.ConvertFromString(product.StatusColor);
            }
            catch { }

            var statusBorder = new Border
            {
                Background = new SolidColorBrush(Color.FromArgb(28, statusCol.R, statusCol.G, statusCol.B)),
                BorderBrush = new SolidColorBrush(Color.FromArgb(90, statusCol.R, statusCol.G, statusCol.B)),
                BorderThickness = new Thickness(1),
                CornerRadius = new CornerRadius(3),
                Padding = new Thickness(6, 1, 6, 1)
            };
            statusBorder.Child = new TextBlock
            {
                Text = product.Status.ToUpperInvariant(),
                FontFamily = (FontFamily)FindResource("MonoFont"),
                FontSize = 9,
                FontWeight = FontWeights.SemiBold,
                Foreground = new SolidColorBrush(statusCol)
            };
            headerRow.Children.Add(statusBorder);

            leftStack.Children.Add(headerRow);

            // Description
            leftStack.Children.Add(new TextBlock
            {
                Text = product.Description,
                FontFamily = (FontFamily)FindResource("UiFont"),
                FontSize = 11,
                Foreground = (Brush)FindResource("TextMedium"),
                Margin = new Thickness(0, 0, 0, 6)
            });

            // Feature tags
            if (product.Features != null && product.Features.Count > 0)
            {
                var tagsRow = new StackPanel { Orientation = Orientation.Horizontal };
                foreach (var feat in product.Features)
                {
                    var tag = new Border
                    {
                        Background = new SolidColorBrush(Color.FromRgb(16, 18, 23)),
                        BorderBrush = new SolidColorBrush(Color.FromRgb(28, 31, 39)),
                        BorderThickness = new Thickness(1),
                        CornerRadius = new CornerRadius(3),
                        Padding = new Thickness(6, 1, 6, 1),
                        Margin = new Thickness(0, 0, 5, 0)
                    };
                    tag.Child = new TextBlock
                    {
                        Text = feat.ToUpperInvariant(),
                        FontFamily = (FontFamily)FindResource("MonoFont"),
                        FontSize = 9,
                        Foreground = (Brush)FindResource("TextMedium")
                    };
                    tagsRow.Children.Add(tag);
                }
                leftStack.Children.Add(tagsRow);
            }

            Grid.SetColumn(leftStack, 0);
            grid.Children.Add(leftStack);

            // Right Section: Launch Button
            var btnLaunch = new Button
            {
                Style = (Style)FindResource("PrimaryButtonStyle"),
                Content = "ЗАПУСТИТЬ",
                Width = 98,
                Height = 32,
                VerticalAlignment = VerticalAlignment.Center,
                Margin = new Thickness(12, 0, 0, 0)
            };

            btnLaunch.Click += async (s, e) =>
            {
                await HandleLaunchProductAsync(product, btnLaunch);
            };

            Grid.SetColumn(btnLaunch, 1);
            grid.Children.Add(btnLaunch);

            innerCard.Child = grid;
            outerBezel.Child = innerCard;
            return outerBezel;
        }

        private async Task HandleLaunchProductAsync(ProductItem product, Button btn)
        {
            if (_isBusy) return;
            _isBusy = true;
            btn.IsEnabled = false;

            TxtInjectStatus.Text = $"Запуск {product.Name}...";
            TxtInjectStatus.Foreground = (Brush)FindResource("TextMedium");
            ProgressInject.Value = 0;
            TxtInjectPercent.Text = "0%";

            var result = await Injector.LaunchProductAsync(product, _authClient, (status, pct) =>
            {
                Dispatcher.Invoke(() =>
                {
                    TxtInjectStatus.Text = status;
                    ProgressInject.Value = pct;
                    TxtInjectPercent.Text = $"{(int)pct}%";
                });
            });

            if (result.Success)
            {
                TxtInjectStatus.Text = $"[УСПЕХ] {result.Message}";
                TxtInjectStatus.Foreground = (Brush)FindResource("StatusGreen");
            }
            else
            {
                TxtInjectStatus.Text = $"[ОШИБКА] {result.Message}";
                TxtInjectStatus.Foreground = (Brush)FindResource("DangerRed");
            }

            btn.IsEnabled = true;
            _isBusy = false;
        }

        private async Task CheckForUpdatesAsync()
        {
            try
            {
                var update = await _authClient.CheckUpdateAsync(LoaderConfig.Version);
                if (update != null && update.UpdateAvailable)
                {
                    Dispatcher.Invoke(() =>
                    {
                        var res = MessageBox.Show(
                            $"Доступна новая версия лоадера: {update.LatestVersion}!\n\nЧто нового:\n{update.ReleaseNotes}\n\nХотите перейти к скачиванию?",
                            "Доступно обновление",
                            MessageBoxButton.YesNo,
                            MessageBoxImage.Information
                        );

                        if (res == MessageBoxResult.Yes && !string.IsNullOrEmpty(update.DownloadUrl))
                        {
                            OpenUrl(update.DownloadUrl);
                        }
                    });
                }
            }
            catch { /* silent */ }
        }

        // ====================================================================
        // Auxiliary & Navigation Actions
        // ====================================================================
        private void BtnPasteKey_Click(object sender, RoutedEventArgs e)
        {
            try
            {
                if (Clipboard.ContainsText())
                {
                    TxtLicenseKey.Text = Clipboard.GetText().Trim();
                }
            }
            catch { }
        }

        private void TxtLicenseKey_KeyDown(object sender, KeyEventArgs e)
        {
            if (e.Key == Key.Enter)
            {
                BtnLogin_Click(sender, e);
            }
        }

        private void BtnLogout_Click(object sender, RoutedEventArgs e)
        {
            KeyStorage.ClearKey();
            TxtLicenseKey.Text = "";
            GridDashboardView.Visibility = Visibility.Collapsed;
            GridLoginView.Visibility = Visibility.Visible;
            BtnLogin.IsEnabled = true;
            BtnLogin.Content = "ВОЙТИ В СИСТЕМУ";
            _isBusy = false;
        }

        private void BtnBuyKey_Click(object sender, RoutedEventArgs e) => OpenUrl(LoaderConfig.PurchaseKeyUrl);
        private void BtnDiscord_Click(object sender, RoutedEventArgs e) => OpenUrl(LoaderConfig.DiscordInviteUrl);
        private void BtnResetHwid_Click(object sender, RoutedEventArgs e) => OpenUrl(LoaderConfig.ResetHwidUrl);

        private static void OpenUrl(string url)
        {
            try
            {
                if (string.IsNullOrEmpty(url)) return;
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch { }
        }
    }
}