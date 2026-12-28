<?php
/**
 * Plugin Name: DF Optimize
 * Plugin URI: https://df-optimize.local
 * Description: Connects WordPress to DF Optimize for inventory, safe optimization actions, backup snapshots and rollback.
 * Version: 1.0.0
 * Author: Danish Farooq
 * Requires at least: 6.0
 * Requires PHP: 8.0
 * License: GPL-2.0-or-later
 * Text Domain: df-optimize
 */

if (!defined('ABSPATH')) {
    exit;
}

final class DF_Optimize_Plugin {
    private const OPTION_SETTINGS = 'df_optimize_settings';
    private const OPTION_BACKUP = 'df_optimize_last_backup';

    public function __construct() {
        add_action('admin_menu', [$this, 'register_admin_page']);
        add_action('admin_init', [$this, 'register_settings']);
        add_action('rest_api_init', [$this, 'register_rest_routes']);
        add_action('wp_head', [$this, 'print_resource_hints'], 1);
        add_filter('script_loader_tag', [$this, 'maybe_defer_script'], 10, 3);
        add_filter('wp_get_attachment_image_attributes', [$this, 'maybe_lazy_load_image'], 10, 3);
        add_filter('emoji_svg_url', [$this, 'maybe_disable_emoji']);
        add_filter('heartbeat_settings', [$this, 'maybe_limit_heartbeat']);
        add_filter('cron_schedules', [$this, 'register_cron_schedule']);
        add_action('df_optimize_auto_sync', [$this, 'sync_with_dashboard']);
        if (!wp_next_scheduled('df_optimize_auto_sync')) {
            wp_schedule_event(time() + 60, 'df_optimize_five_minutes', 'df_optimize_auto_sync');
        }
    }

    private function settings(): array {
        $defaults = [
            'site_token_hash' => '',
            'backend_url' => '',
            'lazy_load' => 0,
            'defer_javascript' => 0,
            'cache_headers' => 0,
            'disable_emoji' => 0,
            'limit_heartbeat' => 0,
        ];
        $saved_settings = get_option(self::OPTION_SETTINGS, []);
        return array_merge($defaults, is_array($saved_settings) ? $saved_settings : []);
    }

    private function update_settings(array $new_settings): void {
        update_option(self::OPTION_SETTINGS, array_merge($this->settings(), $new_settings), false);
    }

    public function register_admin_page(): void {
        add_menu_page(
            __('DF Optimize', 'df-optimize'),
            __('DF Optimize', 'df-optimize'),
            'manage_options',
            'df-optimize',
            [$this, 'render_admin_page'],
            'dashicons-performance',
            58
        );
    }

    public function register_settings(): void {
        register_setting('df_optimize_group', self::OPTION_SETTINGS, [
            'type' => 'array',
            'sanitize_callback' => [$this, 'sanitize_settings'],
            'default' => [],
        ]);
    }

    public function sanitize_settings($submitted_settings): array {
        $current_settings = $this->settings();
        $submitted_settings = is_array($submitted_settings) ? $submitted_settings : [];
        if (!empty($submitted_settings['site_token'])) {
            $current_settings['site_token_hash'] = hash('sha256', sanitize_text_field(wp_unslash($submitted_settings['site_token'])));
        }
        if (isset($submitted_settings['backend_url'])) {
            $current_settings['backend_url'] = esc_url_raw(wp_unslash($submitted_settings['backend_url']));
        }
        foreach (['lazy_load', 'defer_javascript', 'cache_headers', 'disable_emoji', 'limit_heartbeat'] as $setting_name) {
            $current_settings[$setting_name] = empty($submitted_settings[$setting_name]) ? 0 : 1;
        }
        return $current_settings;
    }

    public function render_admin_page(): void {
        if (!current_user_can('manage_options')) {
            return;
        }
        $settings = $this->settings();
        $inventory = $this->collect_inventory();
        ?>
        <div class="wrap">
            <h1><?php esc_html_e('DF Optimize', 'df-optimize'); ?></h1>
            <p><?php esc_html_e('Connect this WordPress site to the DF Optimize dashboard. Safe fixes are applied only after a settings backup snapshot is created.', 'df-optimize'); ?></p>
            <table class="widefat striped" style="max-width:760px;margin:20px 0;">
                <tbody>
                    <tr><th><?php esc_html_e('Site URL', 'df-optimize'); ?></th><td><?php echo esc_html($inventory['siteUrl']); ?></td></tr>
                    <tr><th><?php esc_html_e('WordPress', 'df-optimize'); ?></th><td><?php echo esc_html($inventory['wordpressVersion']); ?></td></tr>
                    <tr><th><?php esc_html_e('PHP', 'df-optimize'); ?></th><td><?php echo esc_html($inventory['phpVersion']); ?></td></tr>
                    <tr><th><?php esc_html_e('Active theme', 'df-optimize'); ?></th><td><?php echo esc_html($inventory['theme']); ?></td></tr>
                    <tr><th><?php esc_html_e('Plugins', 'df-optimize'); ?></th><td><?php echo esc_html($inventory['activePlugins'] . ' active / ' . $inventory['inactivePlugins'] . ' inactive'); ?></td></tr>
                    <tr><th><?php esc_html_e('Connection', 'df-optimize'); ?></th><td><?php echo $settings['site_token_hash'] ? esc_html__('Token saved', 'df-optimize') : esc_html__('Not connected', 'df-optimize'); ?></td></tr>
                </tbody>
            </table>
            <form method="post" action="options.php">
                <?php settings_fields('df_optimize_group'); ?>
                <table class="form-table" role="presentation">
                    <tr>
                        <th scope="row"><label for="df-site-token"><?php esc_html_e('Dashboard site token', 'df-optimize'); ?></label></th>
                        <td>
                            <input id="df-site-token" class="regular-text" type="password" autocomplete="new-password"
                                   name="<?php echo esc_attr(self::OPTION_SETTINGS); ?>[site_token]" value="" />
                            <p class="description"><?php esc_html_e('Paste the one-time token shown when adding this site in DF Optimize. Only its SHA-256 hash is stored.', 'df-optimize'); ?></p>
                        </td>
                    </tr>
                    <tr>
                        <th scope="row"><label for="df-backend-url"><?php esc_html_e('DF Optimize backend URL', 'df-optimize'); ?></label></th>
                        <td>
                            <input id="df-backend-url" class="regular-text" type="url" placeholder="https://your-backend.example.com/api/v1"
                                   name="<?php echo esc_attr(self::OPTION_SETTINGS); ?>[backend_url]" value="<?php echo esc_attr($settings['backend_url']); ?>" />
                            <p class="description"><?php esc_html_e('After this one-time connection, the plugin syncs automatically every five minutes and applies queued safe fixes without a prompt.', 'df-optimize'); ?></p>
                        </td>
                    </tr>
                    <?php
                    $toggle_labels = [
                        'lazy_load' => __('Lazy-load images', 'df-optimize'),
                        'defer_javascript' => __('Defer non-critical JavaScript', 'df-optimize'),
                        'cache_headers' => __('Add browser cache resource hints', 'df-optimize'),
                        'disable_emoji' => __('Disable WordPress emoji assets', 'df-optimize'),
                        'limit_heartbeat' => __('Limit admin Heartbeat frequency', 'df-optimize'),
                    ];
                    foreach ($toggle_labels as $setting_name => $setting_label) :
                    ?>
                    <tr>
                        <th scope="row"><?php echo esc_html($setting_label); ?></th>
                        <td><label><input type="checkbox" name="<?php echo esc_attr(self::OPTION_SETTINGS . '[' . $setting_name . ']'); ?>" value="1" <?php checked(1, $settings[$setting_name]); ?> /> <?php esc_html_e('Enabled', 'df-optimize'); ?></label></td>
                    </tr>
                    <?php endforeach; ?>
                </table>
                <?php submit_button(__('Save DF Optimize settings', 'df-optimize')); ?>
            </form>
        </div>
        <?php
    }

    public function register_rest_routes(): void {
        register_rest_route('df-optimize/v1', '/inventory', [
            'methods' => WP_REST_Server::READABLE,
            'callback' => [$this, 'rest_inventory'],
            'permission_callback' => [$this, 'authorize_rest_request'],
        ]);
        register_rest_route('df-optimize/v1', '/optimize', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [$this, 'rest_optimize'],
            'permission_callback' => [$this, 'authorize_rest_request'],
            'args' => [
                'actions' => [
                    'required' => true,
                    'type' => 'array',
                    'items' => ['type' => 'string'],
                ],
            ],
        ]);
        register_rest_route('df-optimize/v1', '/rollback', [
            'methods' => WP_REST_Server::CREATABLE,
            'callback' => [$this, 'rest_rollback'],
            'permission_callback' => [$this, 'authorize_rest_request'],
        ]);
    }

    public function authorize_rest_request(WP_REST_Request $request): bool {
        if (current_user_can('manage_options')) {
            return true;
        }
        $submitted_token = (string) $request->get_header('x-df-site-token');
        $saved_hash = (string) $this->settings()['site_token_hash'];
        if ($submitted_token === '' || $saved_hash === '') {
            return false;
        }
        return hash_equals($saved_hash, hash('sha256', $submitted_token));
    }

    private function collect_inventory(): array {
        if (!function_exists('get_plugins')) {
            require_once ABSPATH . 'wp-admin/includes/plugin.php';
        }
        $all_plugins = get_plugins();
        $active_plugins = (array) get_option('active_plugins', []);
        global $wpdb;
        $database_size = $wpdb->get_var($wpdb->prepare(
            'SELECT SUM(data_length + index_length) FROM information_schema.TABLES WHERE table_schema = %s',
            DB_NAME
        ));
        return [
            'siteName' => get_bloginfo('name'),
            'siteUrl' => home_url('/'),
            'wordpressVersion' => get_bloginfo('version'),
            'phpVersion' => PHP_VERSION,
            'theme' => wp_get_theme()->get('Name'),
            'activePlugins' => count($active_plugins),
            'inactivePlugins' => max(0, count($all_plugins) - count($active_plugins)),
            'databaseSizeMb' => $database_size ? round(((float) $database_size) / 1048576, 2) : null,
            'settings' => array_diff_key($this->settings(), ['site_token_hash' => true]),
        ];
    }

    public function rest_inventory(): WP_REST_Response {
        return new WP_REST_Response(['success' => true, 'inventory' => $this->collect_inventory()], 200);
    }

    private function create_backup_snapshot(): void {
        update_option(self::OPTION_BACKUP, [
            'createdAt' => current_time('mysql', true),
            'settings' => $this->settings(),
        ], false);
    }

    private function cleanup_database(): array {
        global $wpdb;
        $deleted_transients = (int) $wpdb->query(
            "DELETE FROM {$wpdb->options} WHERE option_name LIKE '\\_transient\\_timeout\\_%' AND option_value < UNIX_TIMESTAMP()"
        );
        $deleted_spam = (int) $wpdb->query(
            $wpdb->prepare("DELETE FROM {$wpdb->comments} WHERE comment_approved = %s", 'spam')
        );
        return ['expiredTransientsRemoved' => max(0, $deleted_transients), 'spamCommentsRemoved' => max(0, $deleted_spam)];
    }

    private function apply_actions(array $requested_actions): array {
        $requested_actions = array_map('sanitize_key', $requested_actions);
        $allowed_actions = ['lazy-load', 'defer-javascript', 'cache', 'database-cleanup', 'plugin-health'];
        $actions_to_apply = array_values(array_intersect($requested_actions, $allowed_actions));
        $this->create_backup_snapshot();

        $setting_updates = [];
        if (in_array('lazy-load', $actions_to_apply, true)) {
            $setting_updates['lazy_load'] = 1;
        }
        if (in_array('defer-javascript', $actions_to_apply, true)) {
            $setting_updates['defer_javascript'] = 1;
            $setting_updates['disable_emoji'] = 1;
            $setting_updates['limit_heartbeat'] = 1;
        }
        if (in_array('cache', $actions_to_apply, true)) {
            $setting_updates['cache_headers'] = 1;
        }
        if ($setting_updates) {
            $this->update_settings($setting_updates);
        }

        $cleanup_result = in_array('database-cleanup', $actions_to_apply, true)
            ? $this->cleanup_database()
            : ['expiredTransientsRemoved' => 0, 'spamCommentsRemoved' => 0];

        return [
            'success' => true,
            'backupCreated' => true,
            'appliedActions' => $actions_to_apply,
            'manualReviewActions' => array_values(array_diff($requested_actions, $actions_to_apply)),
            'cleanup' => $cleanup_result,
            'inventory' => $this->collect_inventory(),
        ];
    }

    public function rest_optimize(WP_REST_Request $request): WP_REST_Response {
        return new WP_REST_Response($this->apply_actions((array) $request->get_param('actions')), 200);
    }

    public function register_cron_schedule(array $schedules): array {
        $schedules['df_optimize_five_minutes'] = [
            'interval' => 300,
            'display' => __('Every five minutes (DF Optimize)', 'df-optimize'),
        ];
        return $schedules;
    }

    private function dashboard_request(string $path, array $body) {
        $settings = $this->settings();
        if (empty($settings['backend_url']) || empty($settings['site_token_hash'])) {
            return new WP_Error('df_optimize_not_connected', 'DF Optimize backend URL or site token is missing.');
        }
        return wp_remote_post(trailingslashit($settings['backend_url']) . ltrim($path, '/'), [
            'timeout' => 30,
            'headers' => [
                'Content-Type' => 'application/json',
                'X-DF-Site-Token-Hash' => $settings['site_token_hash'],
            ],
            'body' => wp_json_encode($body),
        ]);
    }

    public function sync_with_dashboard(): void {
        $sync_response = $this->dashboard_request('plugin/sync', ['inventory' => $this->collect_inventory()]);
        if (is_wp_error($sync_response) || wp_remote_retrieve_response_code($sync_response) !== 200) {
            return;
        }
        $sync_data = json_decode(wp_remote_retrieve_body($sync_response), true);
        foreach ((array) ($sync_data['jobs'] ?? []) as $job) {
            if (empty($job['id'])) {
                continue;
            }
            if (($job['status'] ?? '') === 'rollback-queued') {
                $rollback_result = $this->restore_backup_snapshot();
                $completion_body = [
                    'appliedActions' => [],
                    'manualReviewActions' => [],
                    'cleanup' => [],
                    'message' => $rollback_result['message'],
                ];
            } else {
                $apply_result = $this->apply_actions((array) ($job['actions'] ?? []));
                $completion_body = [
                    'appliedActions' => $apply_result['appliedActions'],
                    'manualReviewActions' => $apply_result['manualReviewActions'],
                    'cleanup' => $apply_result['cleanup'],
                ];
            }
            $this->dashboard_request('plugin/jobs/' . rawurlencode($job['id']) . '/complete', $completion_body);
        }
    }

    private function restore_backup_snapshot(): array {
        $backup_snapshot = get_option(self::OPTION_BACKUP, []);
        if (!is_array($backup_snapshot) || empty($backup_snapshot['settings'])) {
            return ['success' => false, 'message' => 'No DF Optimize backup snapshot is available.'];
        }
        update_option(self::OPTION_SETTINGS, $backup_snapshot['settings'], false);
        return [
            'success' => true,
            'message' => 'DF Optimize settings were restored from the latest backup snapshot.',
            'backupCreatedAt' => $backup_snapshot['createdAt'] ?? null,
        ];
    }

    public function rest_rollback(): WP_REST_Response {
        $rollback_result = $this->restore_backup_snapshot();
        return new WP_REST_Response($rollback_result, $rollback_result['success'] ? 200 : 404);
    }

    public function print_resource_hints(): void {
        if (empty($this->settings()['cache_headers'])) {
            return;
        }
        echo '<meta http-equiv="x-dns-prefetch-control" content="on">' . "\n";
    }

    public function maybe_defer_script(string $tag, string $handle, string $source): string {
        if (is_admin() || empty($this->settings()['defer_javascript'])) {
            return $tag;
        }
        $critical_handles = ['jquery', 'jquery-core', 'jquery-migrate'];
        if (in_array($handle, $critical_handles, true) || str_contains($tag, ' defer')) {
            return $tag;
        }
        return str_replace(' src=', ' defer src=', $tag);
    }

    public function maybe_lazy_load_image(array $attributes): array {
        if (!is_admin() && !empty($this->settings()['lazy_load']) && empty($attributes['loading'])) {
            $attributes['loading'] = 'lazy';
            $attributes['decoding'] = $attributes['decoding'] ?? 'async';
        }
        return $attributes;
    }

    public function maybe_disable_emoji(string $emoji_url): string {
        return empty($this->settings()['disable_emoji']) ? $emoji_url : '';
    }

    public function maybe_limit_heartbeat(array $heartbeat_settings): array {
        if (!empty($this->settings()['limit_heartbeat'])) {
            $heartbeat_settings['interval'] = 60;
        }
        return $heartbeat_settings;
    }
}

new DF_Optimize_Plugin();
