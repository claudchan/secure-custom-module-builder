<?php
/**
 * React module builder: admin page, REST API, and live preview.
 *
 * The builder reads and writes exactly the same scmb_module post meta as the
 * classic ACF edit screen, so the block engine, import/export, and existing
 * modules are unaffected. Values a user did not change are written back
 * byte-for-byte as stored; only changed values are sanitized.
 */

if (!defined('ABSPATH')) {
    exit;
}

class SCMB_Builder {

    const PAGE_SLUG = 'scmb-builder';
    const PARENT_SLUG = 'edit.php?post_type=scmb_module';
    const HOOK_SUFFIX = 'scmb_module_page_scmb-builder';
    const REST_NAMESPACE = 'scmb/v1';
    const PREVIEW_NONCE_ACTION = 'scmb_builder_preview';
    const CLASSIC_QUERY_ARG = 'scmb_classic';

    /**
     * Module configuration meta names mapped to their ACF field keys.
     */
    const CONFIG_FIELDS = [
        'module_label' => 'field_module_label',
        'module_key' => 'field_module_key',
        'module_category' => 'field_module_category',
        'module_icon' => 'field_module_icon',
        'module_description' => 'field_module_description',
        'module_preview_image' => 'field_module_preview_image',
        'module_status' => 'field_module_status',
        'module_single_instance' => 'field_module_single_instance',
        'module_compact_code' => 'field_module_compact_code',
    ];

    /**
     * Module template meta names mapped to their ACF field keys.
     */
    const TEMPLATE_FIELDS = [
        'module_html' => 'field_module_html',
        'module_css' => 'field_module_css',
        'module_js' => 'field_module_js',
    ];

    /**
     * Sub-field names of one module_fields repeater row.
     */
    const ROW_KEYS = [
        'field_label',
        'field_name',
        'field_type',
        'field_default',
        'field_choices',
        'field_allow_null',
        'field_required',
        'field_sub_fields',
        'field_repeater_max',
    ];

    /**
     * Field types selectable for top-level module fields.
     */
    const FIELD_TYPES = ['text', 'textarea', 'wysiwyg', 'image', 'url', 'select', 'checkbox', 'true_false', 'repeater'];

    private static $instance = null;

    public static function get_instance() {
        if (null === self::$instance) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    private function __construct() {
        add_action('admin_menu', [$this, 'register_page'], 20);
        add_action('admin_enqueue_scripts', [$this, 'enqueue_assets']);
        add_filter('admin_body_class', [$this, 'admin_body_class']);
        add_filter('admin_title', [$this, 'admin_title'], 10, 2);
        add_action('load-' . self::HOOK_SUFFIX, [$this, 'set_page_title']);
        add_filter('submenu_file', [$this, 'highlight_submenu']);
        add_action('rest_api_init', [$this, 'register_routes']);

        // Route module editing to the builder, keeping the classic screen reachable.
        add_action('load-post.php', [$this, 'redirect_classic_edit']);
        add_action('load-post-new.php', [$this, 'redirect_classic_new']);
        add_filter('get_edit_post_link', [$this, 'filter_edit_post_link'], 10, 3);
        add_filter('post_row_actions', [$this, 'add_classic_row_action'], 10, 2);
        add_filter('redirect_post_location', [$this, 'keep_classic_after_save'], 10, 2);
        add_action('edit_form_top', [$this, 'render_classic_screen_notice']);

        add_action('template_redirect', [$this, 'render_preview_frame'], 0);
    }

    /**
     * Whether an admin page hook belongs to the builder screen.
     *
     * @param string $hook Admin page hook suffix.
     * @return bool
     */
    public static function is_builder_hook($hook) {
        return self::HOOK_SUFFIX === $hook;
    }

    /**
     * Get the builder URL for a module (0 opens a new, unsaved module).
     *
     * @param int $module_id Module post ID.
     * @return string
     */
    public static function get_builder_url($module_id = 0) {
        $args = ['page' => self::PAGE_SLUG];

        if ($module_id) {
            $args['module'] = (int) $module_id;
        }

        return add_query_arg($args, admin_url(self::PARENT_SLUG));
    }

    /**
     * Get the classic ACF edit screen URL for a module.
     *
     * @param int $module_id Module post ID.
     * @return string
     */
    public static function get_classic_url($module_id = 0) {
        if ($module_id) {
            return add_query_arg(
                [
                    'post' => (int) $module_id,
                    'action' => 'edit',
                    self::CLASSIC_QUERY_ARG => 1,
                ],
                admin_url('post.php')
            );
        }

        return add_query_arg(
            [
                'post_type' => 'scmb_module',
                self::CLASSIC_QUERY_ARG => 1,
            ],
            admin_url('post-new.php')
        );
    }

    /**
     * Register the builder page under Module Builder, hidden from the menu.
     *
     * @return void
     */
    public function register_page() {
        add_submenu_page(
            self::PARENT_SLUG,
            __('Module Builder', 'secure-custom-module-builder'),
            __('Module Builder', 'secure-custom-module-builder'),
            'edit_posts',
            self::PAGE_SLUG,
            [$this, 'render_page']
        );

        // Keep the page registered (and reachable) but out of the submenu.
        remove_submenu_page(self::PARENT_SLUG, self::PAGE_SLUG);
    }

    /**
     * Highlight the right submenu item while the builder is open.
     *
     * @param string|null $submenu_file Current submenu file.
     * @return string|null
     */
    public function highlight_submenu($submenu_file) {
        if (!$this->is_builder_request()) {
            return $submenu_file;
        }

        // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only menu highlighting.
        return empty($_GET['module']) ? 'post-new.php?post_type=scmb_module' : self::PARENT_SLUG;
    }

    /**
     * Give the hidden page a title; core can't find one for pages removed
     * from the submenu and would pass null to strip_tags() in admin-header.php.
     *
     * @return void
     */
    public function set_page_title() {
        global $title;

        $title = __('Module Builder', 'secure-custom-module-builder'); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited -- core reads it for the admin header.
    }

    /**
     * Set the document title on the builder page.
     *
     * @param string $admin_title Full admin title.
     * @param string $title       Page title.
     * @return string
     */
    public function admin_title($admin_title, $title) {
        if (!$this->is_builder_request()) {
            return $admin_title;
        }

        /* translators: %s: Site name. */
        return sprintf(__('Module Builder &lsaquo; %s', 'secure-custom-module-builder'), get_bloginfo('name'));
    }

    /**
     * Add a body class used to lay the builder out full-height.
     *
     * @param string $classes Space-separated body classes.
     * @return string
     */
    public function admin_body_class($classes) {
        if ($this->is_builder_request()) {
            $classes .= ' scmb-builder-screen';
        }

        return $classes;
    }

    /**
     * Whether the current admin request is for the builder page.
     *
     * @return bool
     */
    private function is_builder_request() {
        // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only page detection.
        return is_admin() && isset($_GET['page']) && self::PAGE_SLUG === sanitize_key(wp_unslash($_GET['page']));
    }

    /**
     * Render the builder mount point.
     *
     * @return void
     */
    public function render_page() {
        if (!current_user_can('edit_posts')) {
            wp_die(esc_html__('You do not have sufficient permissions to access this page.', 'secure-custom-module-builder'));
        }

        // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only module ID.
        $module_id = isset($_GET['module']) ? absint($_GET['module']) : 0;

        if ($module_id && (!$this->is_module($module_id) || !current_user_can('edit_post', $module_id))) {
            wp_die(esc_html__('This module does not exist or you are not allowed to edit it.', 'secure-custom-module-builder'));
        }

        if (!$this->builder_is_built()) {
            printf(
                '<div class="wrap"><div class="notice notice-warning"><p>%s <a href="%s">%s</a></p></div></div>',
                esc_html__('The Module Builder needs WordPress 6.6 or newer.', 'secure-custom-module-builder'),
                esc_url(self::get_classic_url($module_id)),
                esc_html__('Use the classic editor instead.', 'secure-custom-module-builder')
            );
            return;
        }

        echo '<div id="scmb-builder-root" class="scmb-builder-root"><p class="scmb-builder-loading">' . esc_html__('Loading Module Builder…', 'secure-custom-module-builder') . '</p></div>';
        echo '<noscript><p>' . esc_html__('The Module Builder needs JavaScript.', 'secure-custom-module-builder') . ' <a href="' . esc_url(self::get_classic_url($module_id)) . '">' . esc_html__('Use the classic editor instead.', 'secure-custom-module-builder') . '</a></p></noscript>';
    }

    /**
     * Enqueue the builder app on its admin page.
     *
     * @param string $hook Admin page hook suffix.
     * @return void
     */
    public function enqueue_assets($hook) {
        if (!self::is_builder_hook($hook)) {
            return;
        }

        if (!$this->builder_is_built()) {
            return;
        }

        $asset = $this->get_build_asset();

        SCMB_Admin::get_instance()->enqueue_codemirror_assets();
        wp_enqueue_media();

        wp_enqueue_style('wp-components');
        wp_enqueue_style(
            'scmb-builder',
            SCMB_PLUGIN_URL . 'build/builder/style-index.css',
            ['wp-components', 'scmb-codemirror', 'scmb-codemirror-theme-nord'],
            $asset['version']
        );
        wp_style_add_data('scmb-builder', 'rtl', 'replace');

        wp_enqueue_script(
            'scmb-builder',
            SCMB_PLUGIN_URL . 'build/builder/index.js',
            array_merge($asset['dependencies'], ['scmb-codemirror-mode-htmlmixed', 'scmb-codemirror-mode-css', 'scmb-codemirror-mode-javascript', 'scmb-codemirror-addon-edit-matchbrackets', 'scmb-codemirror-addon-edit-closetag']),
            $asset['version'],
            true
        );

        // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only module ID.
        $module_id = isset($_GET['module']) ? absint($_GET['module']) : 0;

        wp_add_inline_script(
            'scmb-builder',
            'window.scmbBuilderConfig = ' . wp_json_encode([
                'moduleId' => $module_id,
                'restPath' => '/' . self::REST_NAMESPACE,
                'listUrl' => admin_url(self::PARENT_SLUG),
                'builderUrl' => self::get_builder_url(),
                'classicUrl' => self::get_classic_url(),
                'previewUrl' => home_url('/'),
                'previewNonce' => wp_create_nonce(self::PREVIEW_NONCE_ACTION),
                'categories' => $this->get_category_choices(),
                'fieldTypes' => self::FIELD_TYPES,
                'canRunScripts' => current_user_can('manage_options'),
                'canApproveScripts' => current_user_can('manage_options'),
            ]) . ';',
            'before'
        );

        wp_set_script_translations('scmb-builder', 'secure-custom-module-builder');
    }

    /**
     * Get the block category choices from the module configuration field.
     *
     * @return array<string,string>
     */
    private function get_category_choices() {
        $choices = [];

        if (function_exists('acf_get_field')) {
            $field = acf_get_field('field_module_category');

            if (!empty($field['choices']) && is_array($field['choices'])) {
                $choices = $field['choices'];
            }
        }

        if (empty($choices)) {
            $choices = ['custom' => __('Custom', 'secure-custom-module-builder')];
        }

        return $choices;
    }

    /**
     * Send module edit screens to the builder unless the classic screen was requested.
     *
     * @return void
     */
    public function redirect_classic_edit() {
        // phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only routing of a GET request.
        if ('GET' !== ($_SERVER['REQUEST_METHOD'] ?? '') || !empty($_GET[self::CLASSIC_QUERY_ARG])) {
            return;
        }

        $action = isset($_GET['action']) ? sanitize_key(wp_unslash($_GET['action'])) : '';
        $post_id = isset($_GET['post']) ? absint($_GET['post']) : 0;
        // phpcs:enable WordPress.Security.NonceVerification.Recommended

        if ('edit' !== $action || !$post_id || !$this->is_module($post_id) || !$this->builder_is_built()) {
            return;
        }

        wp_safe_redirect(self::get_builder_url($post_id));
        exit;
    }

    /**
     * Send "Add New Module" to the builder unless the classic screen was requested.
     *
     * @return void
     */
    public function redirect_classic_new() {
        // phpcs:disable WordPress.Security.NonceVerification.Recommended -- Read-only routing of a GET request.
        if (!empty($_GET[self::CLASSIC_QUERY_ARG])) {
            return;
        }

        $post_type = isset($_GET['post_type']) ? sanitize_key(wp_unslash($_GET['post_type'])) : '';
        // phpcs:enable WordPress.Security.NonceVerification.Recommended

        if ('scmb_module' !== $post_type || !$this->builder_is_built()) {
            return;
        }

        wp_safe_redirect(self::get_builder_url());
        exit;
    }

    /**
     * Point module edit links at the builder.
     *
     * @param string $link    Edit link.
     * @param int    $post_id Post ID.
     * @param string $context Link context ('display' encodes ampersands).
     * @return string
     */
    public function filter_edit_post_link($link, $post_id, $context) {
        if (!$link || !$this->is_module($post_id) || !$this->builder_is_built()) {
            return $link;
        }

        $url = self::get_builder_url($post_id);

        return 'display' === $context ? esc_url($url) : $url;
    }

    /**
     * Add a "Classic editor" row action on the module list.
     *
     * @param array   $actions Row actions.
     * @param WP_Post $post    Post.
     * @return array
     */
    public function add_classic_row_action($actions, $post) {
        if ('scmb_module' !== $post->post_type || !current_user_can('edit_post', $post->ID)) {
            return $actions;
        }

        $actions['scmb_classic'] = sprintf(
            '<a href="%s">%s</a>',
            esc_url(self::get_classic_url($post->ID)),
            esc_html__('Classic editor', 'secure-custom-module-builder')
        );

        return $actions;
    }

    /**
     * Stay on the classic screen after saving from it.
     *
     * Core builds this redirect from get_edit_post_link(), which points at the
     * builder, so the classic URL is rebuilt here with core's message argument.
     *
     * @param string $location Redirect location after saving a post.
     * @param int    $post_id  Saved post ID.
     * @return string
     */
    public function keep_classic_after_save($location, $post_id) {
        if (!$this->is_module($post_id)) {
            return $location;
        }

        // phpcs:ignore WordPress.Security.NonceVerification.Missing -- core already verified the edit-post nonce.
        $referer = isset($_POST['_wp_http_referer']) ? wp_unslash($_POST['_wp_http_referer']) : '';

        if (!is_string($referer) || false === strpos($referer, self::CLASSIC_QUERY_ARG . '=1')) {
            return $location;
        }

        $query = [];
        wp_parse_str((string) wp_parse_url($location, PHP_URL_QUERY), $query);
        $classic = self::get_classic_url($post_id);

        return isset($query['message']) ? add_query_arg('message', absint($query['message']), $classic) : $classic;
    }

    /**
     * Offer a way back to the builder from the classic edit screen.
     *
     * @param WP_Post $post Post being edited.
     * @return void
     */
    public function render_classic_screen_notice($post) {
        if ('scmb_module' !== $post->post_type || !$this->builder_is_built()) {
            return;
        }

        $url = 'auto-draft' === $post->post_status ? self::get_builder_url() : self::get_builder_url($post->ID);

        printf(
            '<div class="notice notice-info inline"><p>%s <a href="%s">%s</a></p></div>',
            esc_html__('You are using the classic module editor.', 'secure-custom-module-builder'),
            esc_url($url),
            esc_html__('Open in Module Builder', 'secure-custom-module-builder')
        );
    }

    /**
     * Whether the builder can run here: the compiled app exists (it is
     * committed under build/) and WordPress provides every script it needs.
     * The bundle needs react-jsx-runtime (WordPress 6.6+); on older sites the
     * classic edit screen stays in use.
     *
     * @return bool
     */
    private function builder_is_built() {
        $asset = $this->get_build_asset();

        if (!$asset) {
            return false;
        }

        foreach ($asset['dependencies'] as $handle) {
            if (!wp_script_is($handle, 'registered')) {
                return false;
            }
        }

        return true;
    }

    /**
     * Read the compiled app's asset manifest.
     *
     * @return array|null { dependencies: string[], version: string }
     */
    private function get_build_asset() {
        static $asset = false;

        if (false === $asset) {
            $path = SCMB_PLUGIN_DIR . 'build/builder/index.asset.php';
            $data = file_exists($path) ? require $path : null;
            $asset = is_array($data) && isset($data['dependencies'], $data['version']) ? $data : null;
        }

        return $asset;
    }

    /**
     * Whether a post ID is an SCMB module.
     *
     * @param int $post_id Post ID.
     * @return bool
     */
    private function is_module($post_id) {
        return $post_id && 'scmb_module' === get_post_type((int) $post_id);
    }

    /**
     * Register builder REST routes.
     *
     * @return void
     */
    public function register_routes() {
        register_rest_route(self::REST_NAMESPACE, '/modules', [
            [
                'methods' => WP_REST_Server::READABLE,
                'callback' => [$this, 'rest_list_modules'],
                'permission_callback' => [$this, 'can_edit_modules'],
            ],
            [
                'methods' => WP_REST_Server::CREATABLE,
                'callback' => [$this, 'rest_create_module'],
                'permission_callback' => [$this, 'can_create_modules'],
            ],
        ]);

        register_rest_route(self::REST_NAMESPACE, '/modules/(?P<id>\d+)', [
            [
                'methods' => WP_REST_Server::READABLE,
                'callback' => [$this, 'rest_get_module'],
                'permission_callback' => [$this, 'can_edit_module'],
            ],
            [
                'methods' => WP_REST_Server::EDITABLE,
                'callback' => [$this, 'rest_update_module'],
                'permission_callback' => [$this, 'can_edit_module'],
            ],
        ]);
    }

    /**
     * Permission: list modules.
     *
     * @return bool
     */
    public function can_edit_modules() {
        return current_user_can('edit_posts');
    }

    /**
     * Permission: create a module.
     *
     * @return bool
     */
    public function can_create_modules() {
        $post_type = get_post_type_object('scmb_module');

        return $post_type && current_user_can($post_type->cap->create_posts);
    }

    /**
     * Permission: read or update one module.
     *
     * @param WP_REST_Request $request Request.
     * @return bool
     */
    public function can_edit_module($request) {
        $post_id = (int) $request['id'];

        return $this->is_module($post_id) && current_user_can('edit_post', $post_id);
    }

    /**
     * REST: list modules for the builder sidebar.
     *
     * @return WP_REST_Response
     */
    public function rest_list_modules() {
        $posts = get_posts([
            'post_type' => 'scmb_module',
            'post_status' => ['publish', 'draft', 'pending', 'private', 'future'],
            'posts_per_page' => -1,
            'orderby' => 'title',
            'order' => 'ASC',
        ]);

        $modules = [];

        foreach ($posts as $post) {
            if (!current_user_can('edit_post', $post->ID)) {
                continue;
            }

            $modules[] = [
                'id' => $post->ID,
                'title' => $post->post_title,
                'status' => $post->post_status,
                'key' => (string) get_post_meta($post->ID, 'module_key', true),
                'icon' => (string) get_post_meta($post->ID, 'module_icon', true),
                'active' => '1' === (string) get_post_meta($post->ID, 'module_status', true),
            ];
        }

        return rest_ensure_response($modules);
    }

    /**
     * REST: get one module.
     *
     * @param WP_REST_Request $request Request.
     * @return WP_REST_Response
     */
    public function rest_get_module($request) {
        return rest_ensure_response($this->read_module((int) $request['id']));
    }

    /**
     * REST: create a module from builder data.
     *
     * @param WP_REST_Request $request Request.
     * @return WP_REST_Response|WP_Error
     */
    public function rest_create_module($request) {
        $data = $request->get_json_params();

        if (!is_array($data)) {
            return new WP_Error('scmb_invalid_payload', __('Invalid module data.', 'secure-custom-module-builder'), ['status' => 400]);
        }

        $title = sanitize_text_field($data['title'] ?? '');

        if ('' === $title) {
            return new WP_Error('scmb_missing_title', __('Give the module a name before saving.', 'secure-custom-module-builder'), ['status' => 400]);
        }

        $post_id = wp_insert_post([
            'post_type' => 'scmb_module',
            'post_title' => $title,
            'post_status' => $this->sanitize_post_status($data['status'] ?? 'publish'),
        ], true);

        if (is_wp_error($post_id)) {
            return $post_id;
        }

        $this->save_module((int) $post_id, $data, true);

        return rest_ensure_response($this->read_module((int) $post_id));
    }

    /**
     * REST: update a module from builder data.
     *
     * @param WP_REST_Request $request Request.
     * @return WP_REST_Response|WP_Error
     */
    public function rest_update_module($request) {
        $post_id = (int) $request['id'];
        $data = $request->get_json_params();

        if (!is_array($data)) {
            return new WP_Error('scmb_invalid_payload', __('Invalid module data.', 'secure-custom-module-builder'), ['status' => 400]);
        }

        if (array_key_exists('title', $data) && '' === sanitize_text_field((string) $data['title'])) {
            return new WP_Error('scmb_missing_title', __('Give the module a name before saving.', 'secure-custom-module-builder'), ['status' => 400]);
        }

        $this->save_module($post_id, $data, false);

        return rest_ensure_response($this->read_module($post_id));
    }

    /**
     * Read a module's raw stored values.
     *
     * Raw post meta is used (not get_field()) so that unchanged values can be
     * compared and written back exactly as they were stored.
     *
     * @param int $post_id Module post ID.
     * @return array
     */
    public function read_module($post_id) {
        $post = get_post($post_id);
        $config = [];
        $template = [];

        foreach (array_keys(self::CONFIG_FIELDS) as $name) {
            $config[$name] = (string) get_post_meta($post_id, $name, true);
        }

        foreach (array_keys(self::TEMPLATE_FIELDS) as $name) {
            $template[$name] = (string) get_post_meta($post_id, $name, true);
        }

        $image_id = absint($config['module_preview_image']);

        return [
            'id' => (int) $post_id,
            'title' => $post ? $post->post_title : '',
            'status' => $post ? $post->post_status : 'draft',
            'config' => $config,
            'template' => $template,
            'fields' => $this->read_field_rows($post_id),
            'previewImageUrl' => $image_id ? (string) wp_get_attachment_image_url($image_id, 'medium') : '',
            'jsApproved' => '' === trim($template['module_js']) || SCMB_Post_Type::get_instance()->is_js_approved($post_id, $template['module_js']),
            'classicUrl' => self::get_classic_url($post_id),
        ];
    }

    /**
     * Read the raw module_fields repeater rows.
     *
     * @param int $post_id Module post ID.
     * @return array<int,array<string,string>>
     */
    private function read_field_rows($post_id) {
        $count = (int) get_post_meta($post_id, 'module_fields', true);
        $rows = [];

        for ($i = 0; $i < $count; $i++) {
            $row = [];

            foreach (self::ROW_KEYS as $key) {
                $row[$key] = (string) get_post_meta($post_id, 'module_fields_' . $i . '_' . $key, true);
            }

            $rows[] = $row;
        }

        return $rows;
    }

    /**
     * Save builder data to a module.
     *
     * Every value is written through update_field() so ACF/SCF keeps its
     * field-key reference meta. A value equal to what is already stored is
     * written back verbatim; anything else is sanitized first.
     *
     * @param int   $post_id Module post ID.
     * @param array $data    Builder payload.
     * @param bool  $is_new  Whether the module was just created.
     * @return void
     */
    private function save_module($post_id, $data, $is_new) {
        $stored = $this->read_module($post_id);

        if (!$is_new) {
            $post_update = ['ID' => $post_id];

            if (isset($data['title']) && (string) $data['title'] !== $stored['title']) {
                $post_update['post_title'] = sanitize_text_field((string) $data['title']);
            }

            if (isset($data['status']) && (string) $data['status'] !== $stored['status']) {
                $post_update['post_status'] = $this->sanitize_post_status($data['status']);
            }

            if (count($post_update) > 1) {
                wp_update_post($post_update);
            }
        }

        $config = isset($data['config']) && is_array($data['config']) ? $data['config'] : [];
        $template = isset($data['template']) && is_array($data['template']) ? $data['template'] : [];

        foreach (self::CONFIG_FIELDS as $name => $field_key) {
            $value = array_key_exists($name, $config)
                ? $this->resolve_value($config[$name], $stored['config'][$name], [$this, 'sanitize_config_value'], $name)
                : $stored['config'][$name];

            if ($is_new && !array_key_exists($name, $config)) {
                continue;
            }

            $this->write_field($post_id, $field_key, $value);
        }

        foreach (self::TEMPLATE_FIELDS as $name => $field_key) {
            if (!array_key_exists($name, $template)) {
                continue;
            }

            // Template code is stored raw, matching the classic screen. It is
            // sanitized and kses-filtered when rendered and enqueued.
            $this->write_field($post_id, $field_key, is_string($template[$name]) ? $template[$name] : '');
        }

        if (isset($data['fields']) && is_array($data['fields'])) {
            $this->write_field($post_id, 'field_module_fields', $this->resolve_field_rows($data['fields'], $stored['fields']));
        }

        SCMB_Post_Type::get_instance()->ensure_module_key($post_id);
        SCMB_Post_Type::get_instance()->refresh_js_approval($post_id);
    }

    /**
     * Resolve the module_fields rows to store.
     *
     * Each incoming row may carry `orig_index`, the index of the stored row it
     * was loaded from. Values identical to that stored row are kept verbatim,
     * which matters for legacy field names that rendering still falls back to.
     *
     * @param array $rows        Incoming rows.
     * @param array $stored_rows Stored rows.
     * @return array
     */
    private function resolve_field_rows($rows, $stored_rows) {
        $resolved = [];

        foreach ($rows as $row) {
            if (!is_array($row)) {
                continue;
            }

            $values = isset($row['values']) && is_array($row['values']) ? $row['values'] : [];
            $orig_index = isset($row['orig_index']) && is_numeric($row['orig_index']) ? (int) $row['orig_index'] : -1;
            $stored_row = $orig_index >= 0 && isset($stored_rows[$orig_index]) ? $stored_rows[$orig_index] : null;
            $resolved_row = [];

            foreach (self::ROW_KEYS as $key) {
                $stored_value = null !== $stored_row ? $stored_row[$key] : null;
                $incoming = array_key_exists($key, $values) ? $values[$key] : '';

                $resolved_row[$key] = $this->resolve_value($incoming, $stored_value, [$this, 'sanitize_row_value'], $key);
            }

            $resolved[] = $resolved_row;
        }

        return $resolved;
    }

    /**
     * Keep a value verbatim when it matches what is stored, otherwise sanitize it.
     *
     * @param mixed       $incoming  Incoming value.
     * @param string|null $stored    Stored raw value, or null when there is none.
     * @param callable    $sanitizer Sanitizer( $value, $name ).
     * @param string      $name      Value name.
     * @return string
     */
    private function resolve_value($incoming, $stored, $sanitizer, $name) {
        if (is_bool($incoming)) {
            $incoming = $incoming ? '1' : '0';
        }

        if (!is_scalar($incoming) && null !== $incoming) {
            $incoming = '';
        }

        $incoming = (string) $incoming;

        if (null !== $stored && $incoming === $stored) {
            return $stored;
        }

        return (string) call_user_func($sanitizer, $incoming, $name);
    }

    /**
     * Sanitize a changed module configuration value.
     *
     * Also used by imports so both paths store the same shapes.
     *
     * @param string $value Value.
     * @param string $name  Config meta name.
     * @return string
     */
    public function sanitize_config_value($value, $name) {
        switch ($name) {
            case 'module_key':
                return preg_replace('/[^a-z0-9-]/', '', sanitize_title($value));

            case 'module_category':
                $category = sanitize_key($value);
                return array_key_exists($category, $this->get_category_choices()) ? $category : 'custom';

            case 'module_icon':
                return sanitize_key($value);

            case 'module_description':
                return sanitize_textarea_field($value);

            case 'module_preview_image':
                return (string) absint($value);

            case 'module_status':
            case 'module_single_instance':
            case 'module_compact_code':
                return $this->is_truthy($value) ? '1' : '0';

            case 'module_label':
            default:
                return sanitize_text_field($value);
        }
    }

    /**
     * Sanitize a changed module_fields row value.
     *
     * @param string $value Value.
     * @param string $key   Row sub-field name.
     * @return string
     */
    private function sanitize_row_value($value, $key) {
        switch ($key) {
            case 'field_name':
                return $this->normalize_field_name($value);

            case 'field_type':
                $type = sanitize_key($value);
                return in_array($type, self::FIELD_TYPES, true) ? $type : 'text';

            case 'field_default':
                // Plain text is kept as typed; wp_kses_post() would turn "&" into "&amp;".
                return false === strpos($value, '<') ? $value : wp_kses_post($value);

            case 'field_choices':
            case 'field_sub_fields':
                return sanitize_textarea_field($value);

            case 'field_allow_null':
            case 'field_required':
                return $this->is_truthy($value) ? '1' : '0';

            case 'field_repeater_max':
                $max = absint($value);
                return $max > 0 ? (string) $max : '';

            case 'field_label':
            default:
                return sanitize_text_field($value);
        }
    }

    /**
     * Normalize a field name to lowercase snake_case.
     *
     * Mirrors SCMB_Blocks::normalize_template_field_name(); see CLAUDE.md.
     *
     * @param string $value Raw field name.
     * @return string
     */
    private function normalize_field_name($value) {
        $value = strtolower((string) $value);
        $value = preg_replace('/[^a-z0-9_]+/', '_', $value);
        $value = preg_replace('/_+/', '_', $value);
        $value = trim($value, '_');

        if ('' !== $value && !preg_match('/^[a-z_]/', $value)) {
            $value = 'field_' . $value;
        }

        return $value;
    }

    /**
     * Interpret a boolean-ish value.
     *
     * @param string $value Value.
     * @return bool
     */
    private function is_truthy($value) {
        return in_array(strtolower(trim((string) $value)), ['1', 'true', 'yes', 'on'], true);
    }

    /**
     * Write one ACF value, slashing it because update_metadata() unslashes.
     *
     * @param int    $post_id   Module post ID.
     * @param string $field_key ACF field key.
     * @param mixed  $value     Value.
     * @return void
     */
    private function write_field($post_id, $field_key, $value) {
        if (function_exists('update_field')) {
            update_field($field_key, wp_slash($value), $post_id);
        }
    }

    /**
     * Sanitize a module post status.
     *
     * @param mixed $status Status.
     * @return string
     */
    private function sanitize_post_status($status) {
        $status = sanitize_key((string) $status);

        return in_array($status, ['publish', 'draft', 'pending', 'private'], true) ? $status : 'draft';
    }

    /**
     * Render the live preview document for the builder's iframe.
     *
     * The builder posts the unsaved template, CSS, JS, and fields here. The
     * page is rendered on the front end so the theme's styles load, but only
     * the module markup is output inside wp_head()/wp_footer().
     *
     * @return void
     */
    public function render_preview_frame() {
        if (empty($_POST['scmb_builder_preview'])) {
            return;
        }

        $nonce = isset($_POST['_scmb_nonce']) ? sanitize_text_field(wp_unslash($_POST['_scmb_nonce'])) : '';

        if (!wp_verify_nonce($nonce, self::PREVIEW_NONCE_ACTION) || !current_user_can('edit_posts')) {
            wp_die(esc_html__('The preview link has expired. Reload the Module Builder.', 'secure-custom-module-builder'), '', ['response' => 403]);
        }

        // Raw JSON: decoded, then every value is escaped or kses-filtered by the renderer.
        // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
        $payload = isset($_POST['payload']) ? json_decode(wp_unslash($_POST['payload']), true) : null;
        $payload = is_array($payload) ? $payload : [];

        $html = isset($payload['html']) && is_string($payload['html']) ? $payload['html'] : '';
        $css = isset($payload['css']) && is_string($payload['css']) ? $payload['css'] : '';
        $js = isset($payload['js']) && is_string($payload['js']) ? $payload['js'] : '';
        $compact = !empty($payload['compact']);
        $fields = isset($payload['fields']) && is_array($payload['fields']) ? $payload['fields'] : [];

        $blocks = SCMB_Blocks::get_instance();
        $markup = $blocks->render_builder_preview($html, $fields);

        add_action('wp_enqueue_scripts', function () use ($blocks, $css, $js, $compact) {
            $blocks->enqueue_builder_preview_assets($css, $js, $compact);
        }, 100);

        show_admin_bar(false);
        nocache_headers();
        header('X-Robots-Tag: noindex, nofollow');
        ?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo('charset'); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php wp_head(); ?>
<style>body.scmb-builder-preview{margin:0}.scmb-builder-preview-empty{padding:40px;font:14px/1.5 sans-serif;color:#757575;text-align:center}</style>
</head>
<body <?php body_class('scmb-builder-preview'); ?>>
<?php
        if ('' === $markup) {
            echo '<p class="scmb-builder-preview-empty">' . esc_html__('Add HTML to the template to see a preview.', 'secure-custom-module-builder') . '</p>';
        } else {
            // Already passed through wp_kses() with the module template allow-list.
            echo $markup; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
        }

        wp_footer();
?>
</body>
</html><?php
        exit;
    }
}
