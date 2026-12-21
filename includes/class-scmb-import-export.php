<?php
/**
 * Module import/export admin tools.
 */

if (!defined('ABSPATH')) {
    exit;
}

class SCMB_Import_Export {

    private static $instance = null;
    private $page_slug = 'scmb-import-export';
    private $transient_prefix = 'scmb_import_package_';

    public static function get_instance() {
        if (null === self::$instance) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    private function __construct() {
        add_action('admin_menu', [$this, 'register_admin_page']);
        add_action('admin_post_scmb_export_modules', [$this, 'handle_export']);
    }

    /**
     * Add the Import / Export page under Module Builder.
     */
    public function register_admin_page() {
        add_submenu_page(
            'edit.php?post_type=scmb_module',
            __('Import / Export Modules', 'secure-custom-module-builder'),
            __('Import / Export', 'secure-custom-module-builder'),
            'manage_options',
            $this->page_slug,
            [$this, 'render_page']
        );
    }

    /**
     * Render the admin page and process import preview/confirmation posts.
     */
    public function render_page() {
        if (!current_user_can('manage_options')) {
            wp_die(esc_html__('You do not have permission to manage module imports.', 'secure-custom-module-builder'));
        }

        $notice = null;
        $preview = null;
        $result = null;
        $request_method = isset($_SERVER['REQUEST_METHOD']) ? sanitize_text_field(wp_unslash($_SERVER['REQUEST_METHOD'])) : '';

        if ('POST' === $request_method) {
            $has_import_nonce = isset($_POST['scmb_import_nonce'])
                && wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['scmb_import_nonce'])), 'scmb_import_modules');
            $has_confirm_nonce = isset($_POST['scmb_confirm_nonce'])
                && wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['scmb_confirm_nonce'])), 'scmb_confirm_import');

            if (!$has_import_nonce && !$has_confirm_nonce) {
                $notice = [
                    'type' => 'error',
                    'message' => __('Security check failed. Please try again.', 'secure-custom-module-builder'),
                ];
            } elseif ($has_import_nonce && isset($_POST['scmb_check_import'])) {
                [$notice, $preview] = $this->handle_import_preview();
            } elseif ($has_confirm_nonce && isset($_POST['scmb_confirm_import'])) {
                [$notice, $result] = $this->handle_import_confirm();
            }
        }

        if (
            null === $notice
            && isset($_GET['scmb_export_error'], $_GET['_scmb_notice_nonce'])
            && wp_verify_nonce(sanitize_text_field(wp_unslash($_GET['_scmb_notice_nonce'])), 'scmb_export_notice')
        ) {
            $notice = [
                'type' => 'error',
                'message' => __('No modules matched your export choice, so nothing was downloaded. Select at least one module.', 'secure-custom-module-builder'),
            ];
        }

        $modules = $this->get_all_modules();
        ?>
        <div class="wrap scmb-import-export-wrap">
            <h1><?php esc_html_e('Module Builder: Import / Export', 'secure-custom-module-builder'); ?></h1>

            <?php $this->render_notice($notice); ?>
            <?php $this->render_result($result); ?>

            <div class="scmb-migration-grid">
                <div class="scmb-migration-panel">
                    <h2><?php esc_html_e('Export Modules', 'secure-custom-module-builder'); ?></h2>
                    <p><?php esc_html_e('Download a portable SCMB JSON package that can be imported into another WordPress site.', 'secure-custom-module-builder'); ?></p>

                    <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
                        <input type="hidden" name="action" value="scmb_export_modules">
                        <?php wp_nonce_field('scmb_export_modules', 'scmb_export_nonce'); ?>

                        <table class="form-table" role="presentation">
                            <tr>
                                <th scope="row"><?php esc_html_e('Modules', 'secure-custom-module-builder'); ?></th>
                                <td>
                                    <fieldset>
                                        <label><input type="radio" name="module_scope" value="active" checked> <?php esc_html_e('All active modules', 'secure-custom-module-builder'); ?></label><br>
                                        <label><input type="radio" name="module_scope" value="all"> <?php esc_html_e('All modules', 'secure-custom-module-builder'); ?></label><br>
                                        <label><input type="radio" name="module_scope" value="specific"> <?php esc_html_e('Choose specific modules', 'secure-custom-module-builder'); ?></label>
                                    </fieldset>
                                </td>
                            </tr>
                            <tr>
                                <th scope="row"><?php esc_html_e('Specific Modules', 'secure-custom-module-builder'); ?></th>
                                <td>
                                    <fieldset id="scmb-module-checklist-field" class="scmb-module-checklist-field scmb-module-checklist-field--disabled">
                                        <legend class="screen-reader-text"><?php esc_html_e('Specific Modules', 'secure-custom-module-builder'); ?></legend>

                                        <div class="scmb-module-checklist-toolbar">
                                            <button type="button" class="button-link" data-scmb-check-action="all"><?php esc_html_e('Select all', 'secure-custom-module-builder'); ?></button>
                                            <span aria-hidden="true">|</span>
                                            <button type="button" class="button-link" data-scmb-check-action="none"><?php esc_html_e('Select none', 'secure-custom-module-builder'); ?></button>
                                            <span class="scmb-module-checklist-count">
                                                <?php
                                                echo esc_html(
                                                    sprintf(
                                                        /* translators: %d: number of selected modules. */
                                                        __('%d selected', 'secure-custom-module-builder'),
                                                        0
                                                    )
                                                );
                                                ?>
                                            </span>
                                        </div>

                                        <div class="scmb-module-checklist">
                                            <?php foreach ($modules as $module) : ?>
                                                <label class="scmb-module-checklist-item">
                                                    <input type="checkbox" name="module_ids[]" value="<?php echo esc_attr($module->ID); ?>" disabled>
                                                    <?php echo esc_html($module->post_title); ?>
                                                </label>
                                            <?php endforeach; ?>
                                            <?php if (empty($modules)) : ?>
                                                <p class="scmb-module-checklist-empty"><?php esc_html_e('No modules found.', 'secure-custom-module-builder'); ?></p>
                                            <?php endif; ?>
                                        </div>
                                    </fieldset>
                                    <p class="description"><?php esc_html_e('Used only when "Choose specific modules" is selected.', 'secure-custom-module-builder'); ?></p>
                                </td>
                            </tr>
                        </table>

                        <?php submit_button(__('Download Export File', 'secure-custom-module-builder'), 'primary', 'submit', false); ?>
                    </form>
                </div>

                <div class="scmb-migration-panel">
                    <h2><?php esc_html_e('Import Modules', 'secure-custom-module-builder'); ?></h2>
                    <p><?php esc_html_e('Upload an SCMB JSON package, review the preview, then confirm the import.', 'secure-custom-module-builder'); ?></p>

                    <form method="post" enctype="multipart/form-data">
                        <?php wp_nonce_field('scmb_import_modules', 'scmb_import_nonce'); ?>

                        <table class="form-table" role="presentation">
                            <tr>
                                <th scope="row"><label for="scmb_import_file"><?php esc_html_e('Package File', 'secure-custom-module-builder'); ?></label></th>
                                <td><input type="file" id="scmb_import_file" name="scmb_import_file" accept="application/json,.json" required></td>
                            </tr>
                            <tr>
                                <th scope="row"><?php esc_html_e('Import Mode', 'secure-custom-module-builder'); ?></th>
                                <td>
                                    <select name="import_mode">
                                        <option value="update_matching"><?php esc_html_e('Update matching modules and create new modules', 'secure-custom-module-builder'); ?></option>
                                        <option value="create_new"><?php esc_html_e('Create new modules only', 'secure-custom-module-builder'); ?></option>
                                        <option value="replace_matching"><?php esc_html_e('Replace matching modules', 'secure-custom-module-builder'); ?></option>
                                    </select>
                                    <p class="description"><?php esc_html_e('Updates match by stable module key. Replace mode also falls back to an exact module title match when the key is different or missing.', 'secure-custom-module-builder'); ?></p>
                                </td>
                            </tr>
                        </table>

                        <?php submit_button(__('Check Import', 'secure-custom-module-builder'), 'primary', 'scmb_check_import', false); ?>
                    </form>

                    <?php $this->render_preview($preview); ?>
                </div>
            </div>
        </div>

        <style>
            .scmb-migration-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 20px;
                margin-top: 20px;
            }
            .scmb-migration-panel {
                background: #fff;
                border: 1px solid #c3c4c7;
                padding: 20px;
            }
            .scmb-migration-panel h2 {
                margin-top: 0;
            }
            .scmb-module-checklist-field {
                border: 0;
                margin: 0;
                padding: 0;
                max-width: 480px;
            }
            .scmb-module-checklist-toolbar {
                display: flex;
                align-items: center;
                gap: 8px;
                margin-bottom: 6px;
                font-size: 13px;
            }
            .scmb-module-checklist-toolbar .button-link {
                text-decoration: none;
            }
            .scmb-module-checklist-count {
                margin-left: auto;
                color: #646970;
            }
            .scmb-module-checklist {
                display: flex;
                flex-direction: column;
                max-height: 280px;
                overflow-y: auto;
                border: 1px solid #c3c4c7;
                background: #fff;
                padding: 4px 12px;
            }
            .scmb-module-checklist-item {
                display: block;
                width: 100%;
                padding: 7px 0;
                border-bottom: 1px solid #f0f0f1;
            }
            .scmb-module-checklist-item:last-child {
                border-bottom: 0;
            }
            .scmb-module-checklist-item:hover {
                background: #f6f7f7;
            }
            .scmb-module-checklist-empty {
                margin: 0;
                color: #646970;
            }
            .scmb-module-checklist-field--disabled .scmb-module-checklist {
                background: #f0f0f1;
                color: #a7aaad;
            }
            .scmb-module-checklist-field--disabled .scmb-module-checklist-toolbar {
                opacity: 0.5;
                pointer-events: none;
            }
            .scmb-import-preview {
                border-top: 1px solid #dcdcde;
                margin-top: 20px;
                padding-top: 20px;
            }
            .scmb-import-preview ul {
                list-style: disc;
                margin-left: 20px;
            }
            .scmb-import-scripts {
                margin: 16px 0;
                padding: 12px 16px;
                background: #fcf9e8;
                border-left: 4px solid #dba617;
            }
            .scmb-import-scripts summary {
                cursor: pointer;
                font-weight: 600;
            }
            .scmb-import-code {
                max-height: 240px;
                overflow: auto;
                padding: 10px;
                background: #fff;
                border: 1px solid #dcdcde;
                white-space: pre-wrap;
                word-break: break-word;
            }
            @media (max-width: 1100px) {
                .scmb-migration-grid {
                    grid-template-columns: 1fr;
                }
            }
        </style>
        <script>
            (function () {
                var selectedLabel = <?php echo wp_json_encode(__('%d selected', 'secure-custom-module-builder')); ?>;
                var fieldset = document.getElementById('scmb-module-checklist-field');
                if (!fieldset) {
                    return;
                }

                var scopeRadios = document.querySelectorAll('input[name="module_scope"]');
                var checkboxes = fieldset.querySelectorAll('input[type="checkbox"]');
                var countEl = fieldset.querySelector('.scmb-module-checklist-count');
                var form = fieldset.closest('form');
                var submitButton = form ? form.querySelector('[type="submit"]') : null;

                function updateCount() {
                    var checked = fieldset.querySelectorAll('input[type="checkbox"]:checked').length;
                    var checkedScope = document.querySelector('input[name="module_scope"]:checked');
                    var isSpecific = !!checkedScope && 'specific' === checkedScope.value;

                    if (countEl) {
                        countEl.textContent = selectedLabel.replace('%d', checked);
                    }

                    // An empty "specific" export would download a package that can't be imported.
                    if (submitButton) {
                        submitButton.disabled = isSpecific && 0 === checked;
                    }
                }

                function updateEnabledState() {
                    var checkedScope = document.querySelector('input[name="module_scope"]:checked');
                    var isSpecific = !!checkedScope && 'specific' === checkedScope.value;

                    fieldset.classList.toggle('scmb-module-checklist-field--disabled', !isSpecific);
                    checkboxes.forEach(function (checkbox) {
                        checkbox.disabled = !isSpecific;
                    });

                    if (isSpecific && checkboxes.length) {
                        checkboxes[0].focus();
                    }

                    updateCount();
                }

                scopeRadios.forEach(function (radio) {
                    radio.addEventListener('change', updateEnabledState);
                });

                checkboxes.forEach(function (checkbox) {
                    checkbox.addEventListener('change', updateCount);
                });

                fieldset.querySelectorAll('[data-scmb-check-action]').forEach(function (button) {
                    button.addEventListener('click', function () {
                        var shouldCheck = 'all' === button.getAttribute('data-scmb-check-action');
                        checkboxes.forEach(function (checkbox) {
                            checkbox.checked = shouldCheck;
                        });
                        updateCount();
                    });
                });

                updateEnabledState();
                updateCount();
            })();
        </script>
        <?php
    }

    /**
     * Download a JSON package.
     */
    public function handle_export() {
        if (!current_user_can('manage_options')) {
            wp_die(esc_html__('You do not have permission to export modules.', 'secure-custom-module-builder'));
        }

        check_admin_referer('scmb_export_modules', 'scmb_export_nonce');

        $scope = isset($_POST['module_scope']) ? sanitize_key(wp_unslash($_POST['module_scope'])) : 'active';
        $selected_ids = isset($_POST['module_ids']) && is_array($_POST['module_ids'])
            ? array_map('absint', wp_unslash($_POST['module_ids']))
            : [];

        $modules = $this->get_modules_for_export($scope, $selected_ids);

        if (empty($modules)) {
            wp_safe_redirect(add_query_arg([
                'post_type' => 'scmb_module',
                'page' => $this->page_slug,
                'scmb_export_error' => 'empty',
                '_scmb_notice_nonce' => wp_create_nonce('scmb_export_notice'),
            ], admin_url('edit.php')));
            exit;
        }

        $package = $this->build_export_package($modules);
        $json = wp_json_encode($package, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);

        if (false === $json) {
            wp_die(esc_html__('Could not encode the export package.', 'secure-custom-module-builder'));
        }

        nocache_headers();
        header('Content-Type: application/json; charset=utf-8');
        header('Content-Disposition: attachment; filename=scmb-modules-' . gmdate('Y-m-d-His') . '.json');
        // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON download is generated by wp_json_encode() and sent with an application/json content type.
        echo $json;
        exit;
    }

    /**
     * Build an import preview from an uploaded package.
     *
     * @return array
     */
    private function handle_import_preview() {
        check_admin_referer('scmb_import_modules', 'scmb_import_nonce');

        // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- File upload metadata is sanitized field-by-field below. Keep tmp_name raw because Windows paths use backslashes.
        $file = isset($_FILES['scmb_import_file']) && is_array($_FILES['scmb_import_file'])
            ? $_FILES['scmb_import_file']
            : [];

        if (empty($file) || !isset($file['tmp_name'])) {
            return [['type' => 'error', 'message' => __('No import file was uploaded.', 'secure-custom-module-builder')], null];
        }

        $tmp_name = isset($file['tmp_name']) ? (string) $file['tmp_name'] : '';
        $file_name = isset($file['name']) ? sanitize_file_name(wp_unslash($file['name'])) : '';

        if (!empty($file['error'])) {
            return [['type' => 'error', 'message' => __('The import file could not be uploaded.', 'secure-custom-module-builder')], null];
        }

        if (empty($tmp_name) || !is_uploaded_file($tmp_name)) {
            return [['type' => 'error', 'message' => __('The import file could not be read.', 'secure-custom-module-builder')], null];
        }

        if (!$this->is_json_import_file($file_name)) {
            return [['type' => 'error', 'message' => __('Please upload a valid JSON package file.', 'secure-custom-module-builder')], null];
        }

        $contents = file_get_contents($tmp_name);

        if (false === $contents) {
            return [['type' => 'error', 'message' => __('The import file could not be read.', 'secure-custom-module-builder')], null];
        }

        $package = json_decode($contents, true);

        if (JSON_ERROR_NONE !== json_last_error()) {
            return [['type' => 'error', 'message' => __('The selected file contains invalid JSON.', 'secure-custom-module-builder')], null];
        }

        if (!is_array($package) || empty($package['modules']) || !is_array($package['modules'])) {
            return [['type' => 'error', 'message' => __('The selected file is not a valid SCMB package.', 'secure-custom-module-builder')], null];
        }

        $mode = isset($_POST['import_mode']) ? sanitize_key(wp_unslash($_POST['import_mode'])) : 'update_matching';
        $mode = in_array($mode, ['update_matching', 'create_new', 'replace_matching'], true) ? $mode : 'update_matching';
        $preview = $this->analyze_import_package($package, $mode);
        $token = wp_generate_password(24, false, false);

        set_transient($this->get_import_transient_key($token), [
            'package' => $package,
            'mode' => $mode,
        ], 30 * MINUTE_IN_SECONDS);

        $preview['token'] = $token;

        return [['type' => 'success', 'message' => __('Import check complete. Review the preview before importing.', 'secure-custom-module-builder')], $preview];
    }

    /**
     * Confirm and perform a previously previewed import.
     *
     * @return array
     */
    private function handle_import_confirm() {
        check_admin_referer('scmb_confirm_import', 'scmb_confirm_nonce');

        $token = isset($_POST['import_token']) ? sanitize_text_field(wp_unslash($_POST['import_token'])) : '';
        $payload = get_transient($this->get_import_transient_key($token));

        if (empty($payload['package']) || empty($payload['mode'])) {
            return [['type' => 'error', 'message' => __('The import preview expired. Upload the package again.', 'secure-custom-module-builder')], null];
        }

        delete_transient($this->get_import_transient_key($token));
        $approve_js = !empty($_POST['scmb_approve_js']);
        $result = $this->import_package($payload['package'], $payload['mode'], $approve_js);

        if (!empty($result['failed'])) {
            return [['type' => 'error', 'message' => __('Import failed. No modules were changed.', 'secure-custom-module-builder')], $result];
        }

        return [['type' => 'success', 'message' => __('Import finished.', 'secure-custom-module-builder')], $result];
    }

    /**
     * Build export data.
     *
     * @param array $modules Module posts.
     * @return array
     */
    private function build_export_package($modules) {
        return [
            'schema_version' => '1.0',
            'plugin_version' => defined('SCMB_VERSION') ? SCMB_VERSION : '',
            'exported_at' => gmdate('c'),
            'modules' => array_map([$this, 'build_module_payload'], $modules),
        ];
    }

    /**
     * Build one portable module payload.
     *
     * @param WP_Post $module Module post.
     * @return array
     */
    private function build_module_payload($module) {
        $module_id = $module->ID;
        $module_key = $this->get_module_value($module_id, 'module_key');
        $module_key = $this->sanitize_module_key($module_key ?: $module->post_title);

        return [
            'module_key' => $module_key,
            'title' => $module->post_title,
            'post_status' => $module->post_status,
            'config' => [
                'module_label' => $this->get_module_value($module_id, 'module_label'),
                'module_category' => $this->get_module_value($module_id, 'module_category'),
                'module_icon' => $this->get_module_value($module_id, 'module_icon'),
                'module_description' => $this->get_module_value($module_id, 'module_description'),
                // Raw value keeps "" vs "0"; the URL lets another site find (or drop) the image.
                'module_preview_image' => $this->export_preview_image_id($module_id),
                'module_preview_image_url' => $this->export_preview_image_url($module_id),
                'module_status' => (bool) $this->get_module_value($module_id, 'module_status'),
                'module_single_instance' => (bool) $this->get_module_value($module_id, 'module_single_instance'),
                'module_compact_code' => (bool) $this->get_module_value($module_id, 'module_compact_code'),
            ],
            'template' => [
                'module_html' => $this->get_module_value($module_id, 'module_html'),
                'module_css' => $this->get_module_value($module_id, 'module_css'),
                'module_js' => $this->get_module_value($module_id, 'module_js'),
            ],
            'fields' => $this->get_module_value($module_id, 'module_fields') ?: [],
        ];
    }

    /**
     * Supported package schema major version.
     */
    const SCHEMA_MAJOR = '1';

    /**
     * Work out exactly what an import would do, without writing anything.
     *
     * The preview and the import both use this plan, so the preview always
     * matches the result. A package with errors is rejected as a whole.
     *
     * @param array  $package Import package.
     * @param string $mode    Import mode.
     * @return array{errors:string[],warnings:string[],items:array}
     */
    private function build_import_plan($package, $mode) {
        $plan = [
            'errors' => [],
            'warnings' => [],
            'items' => [],
        ];

        if (isset($package['schema_version'])) {
            $major = strtok((string) $package['schema_version'], '.');

            if (self::SCHEMA_MAJOR !== $major) {
                $plan['errors'][] = sprintf(
                    /* translators: %s: Package schema version. */
                    __('This package uses format version %s, which this version of the plugin cannot read. Update the plugin on this site and try again.', 'secure-custom-module-builder'),
                    (string) $package['schema_version']
                );

                return $plan;
            }
        }

        $seen_keys = [];

        foreach (array_values($package['modules']) as $index => $module) {
            $position = $index + 1;

            if (!is_array($module)) {
                $plan['errors'][] = sprintf(
                    /* translators: %d: Module position in the file. */
                    __('Module #%d in the file is not valid module data.', 'secure-custom-module-builder'),
                    $position
                );
                continue;
            }

            $title = isset($module['title']) && is_scalar($module['title']) ? sanitize_text_field((string) $module['title']) : '';
            $module_key = $this->sanitize_module_key($module['module_key'] ?? $title);
            $name = '' !== $title ? $title : sprintf(
                /* translators: %d: Module position in the file. */
                __('Module #%d', 'secure-custom-module-builder'),
                $position
            );

            if ('' === $title) {
                $plan['errors'][] = sprintf(
                    /* translators: %s: Module name or position. */
                    __('%s has no title.', 'secure-custom-module-builder'),
                    $name
                );
                continue;
            }

            if ('' === $module_key) {
                $plan['errors'][] = sprintf(
                    /* translators: %s: Module title. */
                    __('"%s" has no usable module key.', 'secure-custom-module-builder'),
                    $name
                );
                continue;
            }

            if (isset($seen_keys[$module_key])) {
                $plan['errors'][] = sprintf(
                    /* translators: 1: Module key, 2: First module title, 3: Second module title. */
                    __('The module key "%1$s" is used by both "%2$s" and "%3$s" in this file. Each module in a package needs its own key.', 'secure-custom-module-builder'),
                    $module_key,
                    $seen_keys[$module_key],
                    $title
                );
                continue;
            }

            $seen_keys[$module_key] = $title;

            $match = $this->resolve_import_match($module, $module_key, $mode);

            if (!empty($match['ambiguous'])) {
                $plan['warnings'][] = sprintf(
                    /* translators: %s: Module title. */
                    __('Several modules here are named "%s", so it is unclear which one to replace. A new module will be created instead.', 'secure-custom-module-builder'),
                    $title
                );
            }

            $existing_id = $match['id'];
            $action = $existing_id ? ('create_new' === $mode ? 'duplicate' : 'update') : 'create';

            if ('create' === $action && $this->find_module_by_title($title)) {
                $plan['warnings'][] = sprintf(
                    /* translators: %s: Module title. */
                    __('A module named "%s" already exists with a different key. It will not be overwritten.', 'secure-custom-module-builder'),
                    $title
                );
            }

            if ('update' === $action && 'title' === $match['matched_by']) {
                $plan['warnings'][] = sprintf(
                    /* translators: 1: Module title, 2: Module key. */
                    __('A module named "%1$s" has a different key. Replace mode will overwrite it and set its key to "%2$s".', 'secure-custom-module-builder'),
                    $title,
                    $module_key
                );
            }

            $image = $this->resolve_preview_image($module['config'] ?? []);

            if ($image['missing']) {
                $plan['warnings'][] = sprintf(
                    /* translators: %s: Module title. */
                    __('The preview thumbnail of "%s" is not in this site\'s Media Library, so it will be left empty.', 'secure-custom-module-builder'),
                    $title
                );
            }

            $js = isset($module['template']['module_js']) && is_string($module['template']['module_js']) ? $module['template']['module_js'] : '';

            $plan['items'][] = [
                'module' => $module,
                'title' => $title,
                'module_key' => $module_key,
                'action' => $action,
                'target_id' => 'update' === $action ? $existing_id : 0,
                'preview_image' => $image['value'],
                'js' => $js,
            ];
        }

        return $plan;
    }

    /**
     * Analyze import impact for the preview.
     *
     * @param array  $package Import package.
     * @param string $mode Import mode.
     * @return array
     */
    private function analyze_import_package($package, $mode) {
        $plan = $this->build_import_plan($package, $mode);
        $preview = [
            'mode' => $mode,
            'total' => count($package['modules']),
            'create' => 0,
            'update' => 0,
            'duplicate' => 0,
            'errors' => $plan['errors'],
            'warnings' => $plan['warnings'],
            'scripts' => [],
        ];

        foreach ($plan['items'] as $item) {
            $preview[$item['action']]++;

            if ('' !== trim($item['js'])) {
                $preview['scripts'][] = [
                    'title' => $item['title'],
                    'js' => $item['js'],
                ];
            }
        }

        return $preview;
    }

    /**
     * Perform an import.
     *
     * Nothing is written if the package has errors. If writing fails part
     * way, every change made by this import is rolled back.
     *
     * @param array  $package    Import package.
     * @param string $mode       Import mode.
     * @param bool   $approve_js Whether imported JavaScript may run for all visitors.
     * @return array
     */
    private function import_package($package, $mode, $approve_js = false) {
        $result = [
            'created' => 0,
            'updated' => 0,
            'skipped' => 0,
            'failed' => false,
            'errors' => [],
        ];

        $plan = $this->build_import_plan($package, $mode);

        if (!empty($plan['errors'])) {
            $result['failed'] = true;
            $result['skipped'] = count($package['modules']);
            $result['errors'] = $plan['errors'];

            return $result;
        }

        $created_ids = [];
        $backups = [];

        foreach ($plan['items'] as $item) {
            $module = $item['module'];
            $module_key = $item['module_key'];
            $post_data = [
                'post_title' => $item['title'],
                'post_status' => $this->sanitize_post_status($module['post_status'] ?? 'publish'),
            ];

            if ('update' === $item['action']) {
                $target_id = $item['target_id'];
                $backups[$target_id] = $this->snapshot_module($target_id);
                $updated = wp_update_post(array_merge(['ID' => $target_id], $post_data), true);

                if (is_wp_error($updated)) {
                    return $this->rollback_import($created_ids, $backups, $result, $item['title'], $updated->get_error_message());
                }

                $result['updated']++;
            } else {
                if ('duplicate' === $item['action'] || $this->find_module_by_key($module_key)) {
                    $module_key = $this->make_unique_module_key($module_key);
                }

                $target_id = wp_insert_post(array_merge(['post_type' => 'scmb_module'], $post_data), true);

                if (is_wp_error($target_id) || !$target_id) {
                    $message = is_wp_error($target_id) ? $target_id->get_error_message() : __('The module could not be created.', 'secure-custom-module-builder');
                    return $this->rollback_import($created_ids, $backups, $result, $item['title'], $message);
                }

                $created_ids[] = (int) $target_id;
                $result['created']++;
            }

            $this->update_module_from_payload((int) $target_id, $module, $module_key, $item['preview_image']);

            if ($approve_js) {
                SCMB_Post_Type::get_instance()->refresh_js_approval((int) $target_id);
            }
        }

        return $result;
    }

    /**
     * Undo everything an import wrote so far and report the failure.
     *
     * @param int[]  $created_ids Posts created by this import.
     * @param array  $backups     Snapshots of updated modules, keyed by ID.
     * @param array  $result      Result so far.
     * @param string $title       Module being written when it failed.
     * @param string $message     Error message.
     * @return array
     */
    private function rollback_import($created_ids, $backups, $result, $title, $message) {
        foreach ($created_ids as $post_id) {
            wp_delete_post($post_id, true);
        }

        foreach ($backups as $post_id => $backup) {
            $this->restore_module($post_id, $backup);
        }

        return [
            'created' => 0,
            'updated' => 0,
            'skipped' => 0,
            'failed' => true,
            'errors' => [
                sprintf(
                    /* translators: 1: Module title, 2: Error message. */
                    __('Importing "%1$s" failed: %2$s', 'secure-custom-module-builder'),
                    $title,
                    $message
                ),
                __('All changes from this import were undone, so no modules were changed.', 'secure-custom-module-builder'),
            ],
        ];
    }

    /**
     * Capture a module's post fields and raw meta so it can be restored.
     *
     * @param int $post_id Module post ID.
     * @return array
     */
    private function snapshot_module($post_id) {
        $post = get_post($post_id);

        return [
            'post_title' => $post ? $post->post_title : '',
            'post_status' => $post ? $post->post_status : 'draft',
            'meta' => get_post_meta($post_id),
        ];
    }

    /**
     * Restore a module from snapshot_module() data.
     *
     * @param int   $post_id Module post ID.
     * @param array $backup  Snapshot.
     * @return void
     */
    private function restore_module($post_id, $backup) {
        wp_update_post([
            'ID' => $post_id,
            'post_title' => wp_slash($backup['post_title']),
            'post_status' => $backup['post_status'],
        ]);

        foreach (array_keys(get_post_meta($post_id)) as $meta_key) {
            delete_post_meta($post_id, $meta_key);
        }

        foreach ($backup['meta'] as $meta_key => $values) {
            foreach ($values as $value) {
                add_post_meta($post_id, $meta_key, wp_slash(maybe_unserialize($value)));
            }
        }
    }

    /**
     * Decide which preview thumbnail value to store for an imported module.
     *
     * Attachment IDs differ between sites, so the exported image URL is used
     * to confirm the ID (or find the image here). An image that cannot be
     * found is left empty. An empty value keeps its original form ("" or "0").
     *
     * @param mixed $config Imported config.
     * @return array{value:string,missing:bool}
     */
    private function resolve_preview_image($config) {
        $config = is_array($config) ? $config : [];
        $raw = $config['module_preview_image'] ?? '';
        $url = isset($config['module_preview_image_url']) && is_string($config['module_preview_image_url'])
            ? esc_url_raw($config['module_preview_image_url'])
            : '';
        $id = $this->sanitize_attachment_id($raw);

        if (!$id && '' === $url) {
            return ['value' => '0' === (string) $raw ? '0' : '', 'missing' => false];
        }

        if ($id && wp_attachment_is_image($id) && ('' === $url || wp_get_attachment_url($id) === $url)) {
            return ['value' => (string) $id, 'missing' => false];
        }

        $found = '' !== $url ? attachment_url_to_postid($url) : 0;

        if ($found && wp_attachment_is_image($found)) {
            return ['value' => (string) $found, 'missing' => false];
        }

        return ['value' => '', 'missing' => true];
    }

    /**
     * Update module meta from payload data.
     *
     * @param int    $post_id Module post ID.
     * @param array  $module Module payload.
     * @param string $module_key Stable module key.
     * @return void
     */
    private function update_module_from_payload($post_id, $module, $module_key, $preview_image = '') {
        $config = isset($module['config']) && is_array($module['config']) ? $module['config'] : [];
        $template = isset($module['template']) && is_array($module['template']) ? $module['template'] : [];
        $builder = SCMB_Builder::get_instance();

        $values = [
            'module_key' => $module_key,
            'module_label' => sanitize_text_field($config['module_label'] ?? ($module['title'] ?? '')),
            // Same rules as the module builder: known category, dashicon-safe icon.
            'module_category' => $builder->sanitize_config_value((string) ($config['module_category'] ?? 'custom'), 'module_category'),
            'module_icon' => $builder->sanitize_config_value((string) ($config['module_icon'] ?? 'admin-post'), 'module_icon') ?: 'admin-post',
            'module_description' => sanitize_textarea_field($config['module_description'] ?? ''),
            'module_preview_image' => $preview_image,
            'module_status' => !empty($config['module_status']) ? 1 : 0,
            'module_single_instance' => !empty($config['module_single_instance']) ? 1 : 0,
            'module_compact_code' => !empty($config['module_compact_code']) ? 1 : 0,
            'module_html' => isset($template['module_html']) ? (string) $template['module_html'] : '',
            'module_css' => isset($template['module_css']) ? (string) $template['module_css'] : '',
            'module_js' => isset($template['module_js']) ? (string) $template['module_js'] : '',
            'module_fields' => $this->sanitize_module_fields($module['fields'] ?? []),
        ];

        foreach ($values as $field_name => $value) {
            $this->update_module_value($post_id, $field_name, $value);
        }
    }

    /**
     * Sanitize module field definitions.
     *
     * @param mixed $fields Raw fields.
     * @return array
     */
    private function sanitize_module_fields($fields) {
        if (!is_array($fields)) {
            return [];
        }

        $allowed_types = ['text', 'textarea', 'wysiwyg', 'image', 'url', 'select', 'checkbox', 'true_false', 'repeater'];
        $sanitized = [];

        foreach ($fields as $field) {
            if (!is_array($field)) {
                continue;
            }

            $field_type = sanitize_key($field['field_type'] ?? 'text');
            $sanitized[] = [
                'field_name' => $this->sanitize_imported_field_name($field['field_name'] ?? ''),
                // Labels and defaults may hold safe HTML (classic screen, WYSIWYG
                // defaults from the builder). wp_kses_post() keeps that, and unlike
                // sanitize_text_field() it doesn't drop "%xx" sequences such as %20.
                'field_label' => $this->sanitize_rich_text($field['field_label'] ?? ''),
                'field_type' => in_array($field_type, $allowed_types, true) ? $field_type : 'text',
                'field_default' => $this->sanitize_rich_text($field['field_default'] ?? ''),
                'field_choices' => $this->sanitize_plain_multiline($field['field_choices'] ?? ''),
                'field_allow_null' => !empty($field['field_allow_null']) ? 1 : 0,
                'field_required' => !empty($field['field_required']) ? 1 : 0,
                'field_sub_fields' => $this->normalize_sub_field_lines($this->sanitize_plain_multiline($field['field_sub_fields'] ?? '')),
                'field_repeater_max' => $this->sanitize_repeater_max($field['field_repeater_max'] ?? ''),
            ];
        }

        return array_values(array_filter($sanitized, function($field) {
            return !empty($field['field_name']);
        }));
    }

    /**
     * Cast an imported value to a string (non-scalars become empty).
     *
     * @param mixed $value Value.
     * @return string
     */
    private function scalar_string($value) {
        return is_scalar($value) ? (string) $value : '';
    }

    /**
     * Sanitize text that may contain safe HTML (labels, defaults).
     *
     * Text without tags is kept as is: wp_kses_post() would also rewrite a
     * plain "&" as "&amp;", changing an unchanged value.
     *
     * @param mixed $value Raw value.
     * @return string
     */
    private function sanitize_rich_text($value) {
        $value = wp_check_invalid_utf8($this->scalar_string($value));

        return false === strpos($value, '<') ? $value : wp_kses_post($value);
    }

    /**
     * Sanitize plain multi-line text (choices, sub-field lines) without
     * reformatting it.
     *
     * Removes tags and invalid UTF-8 but, unlike sanitize_textarea_field(),
     * keeps leading/trailing line breaks, spacing, and "%xx" sequences, so an
     * unchanged value comes back byte-for-byte.
     *
     * @param mixed $value Raw value.
     * @return string
     */
    private function sanitize_plain_multiline($value) {
        $value = wp_check_invalid_utf8($this->scalar_string($value));

        if (false === strpos($value, '<')) {
            return $value;
        }

        $value = preg_replace('@<(script|style)[^>]*?>.*?</\\1>@si', '', $value);

        return strip_tags((string) $value);
    }

    /**
     * Sanitize an imported repeater max: empty stays empty, numbers stay numbers.
     *
     * @param mixed $value Raw value.
     * @return string
     */
    private function sanitize_repeater_max($value) {
        $value = trim($this->scalar_string($value));

        return '' === $value ? '' : (string) absint($value);
    }

    /**
     * Clean sub-field lines without changing what is already valid.
     *
     * Line endings are kept as they are, and so are names that are already
     * safe (see sanitize_imported_field_name()), so an export/import round
     * trip stores the same text.
     *
     * @param string $value Raw sub-field text.
     * @return string
     */
    private function normalize_sub_field_lines($value) {
        $pieces = preg_split('/(\r\n|\r|\n)/', (string) $value, -1, PREG_SPLIT_DELIM_CAPTURE);

        if (false === $pieces) {
            return '';
        }

        foreach ($pieces as $index => $piece) {
            // Odd indexes are the captured line endings.
            if ($index % 2) {
                continue;
            }

            $parts = explode('|', $piece);

            if ('' !== trim($parts[0])) {
                preg_match('/^(\s*)(.*?)(\s*)$/s', $parts[0], $matches);
                $parts[0] = ($matches[1] ?? '') . $this->sanitize_imported_field_name($matches[2] ?? $parts[0]) . ($matches[3] ?? '');
            }

            $pieces[$index] = implode('|', $parts);
        }

        return implode('', $pieces);
    }

    /**
     * Sanitize an imported field name, keeping names that are already safe.
     *
     * Names made of letters, numbers, underscores, and hyphens are kept
     * exactly, because rendering still falls back to the stored name for
     * content saved under older (for example hyphenated) names. Anything
     * else is normalized to lowercase snake_case.
     *
     * @param string $value Raw name.
     * @return string
     */
    private function sanitize_imported_field_name($value) {
        $value = trim((string) $value);

        return preg_match('/^[A-Za-z_][A-Za-z0-9_-]*$/', $value) ? $value : $this->normalize_field_name($value);
    }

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
     * Exported preview thumbnail ID: the attachment ID, or the stored empty value ("" or "0").
     *
     * @param int $module_id Module post ID.
     * @return int|string
     */
    private function export_preview_image_id($module_id) {
        $raw = get_post_meta($module_id, 'module_preview_image', true);
        $id = $this->sanitize_attachment_id($raw);

        if ($id) {
            return $id;
        }

        return '0' === (string) $raw ? '0' : '';
    }

    /**
     * Exported preview thumbnail URL, used to match the image on the target site.
     *
     * @param int $module_id Module post ID.
     * @return string
     */
    private function export_preview_image_url($module_id) {
        $id = $this->sanitize_attachment_id(get_post_meta($module_id, 'module_preview_image', true));
        $url = $id ? wp_get_attachment_url($id) : '';

        return $url ? (string) $url : '';
    }

    private function sanitize_attachment_id($value) {
        if (is_array($value)) {
            return absint($value['ID'] ?? $value['id'] ?? 0);
        }

        return is_numeric($value) ? absint($value) : 0;
    }

    /**
     * Check whether an import upload is a JSON file.
     *
     * WordPress installations can disagree about the MIME type for JSON uploads,
     * so extension validation is the stable gate and json_decode validates the
     * actual package contents immediately after the file is read.
     *
     * @param string $file_name Uploaded file name.
     * @return bool
     */
    private function is_json_import_file($file_name) {
        $extension = strtolower((string) pathinfo($file_name, PATHINFO_EXTENSION));

        return 'json' === $extension;
    }

    /**
     * Render import preview.
     *
     * @param array|null $preview Preview data.
     * @return void
     */
    private function render_preview($preview) {
        if (empty($preview)) {
            return;
        }
        ?>
        <div class="scmb-import-preview">
            <h3><?php esc_html_e('Import Preview', 'secure-custom-module-builder'); ?></h3>
            <ul>
                <li><?php
                    printf(
                        /* translators: %d: Number of modules. */
                        esc_html__('%d modules found', 'secure-custom-module-builder'),
                        (int) $preview['total']
                    );
                ?></li>
                <li><?php
                    printf(
                        /* translators: %d: Number of modules. */
                        esc_html__('%d will be created', 'secure-custom-module-builder'),
                        (int) $preview['create']
                    );
                ?></li>
                <li><?php
                    printf(
                        /* translators: %d: Number of modules. */
                        esc_html__('%d will be updated', 'secure-custom-module-builder'),
                        (int) $preview['update']
                    );
                ?></li>
                <li><?php
                    printf(
                        /* translators: %d: Number of modules. */
                        esc_html__('%d duplicate copies will be created', 'secure-custom-module-builder'),
                        (int) $preview['duplicate']
                    );
                ?></li>
            </ul>

            <?php if (!empty($preview['errors'])) : ?>
                <div class="notice notice-error inline">
                    <p><strong><?php esc_html_e('This package cannot be imported. Nothing will be changed.', 'secure-custom-module-builder'); ?></strong></p>
                    <ul>
                        <?php foreach ($preview['errors'] as $error) : ?>
                            <li><?php echo esc_html($error); ?></li>
                        <?php endforeach; ?>
                    </ul>
                </div>
            <?php endif; ?>

            <?php if (!empty($preview['warnings'])) : ?>
                <h4><?php esc_html_e('Warnings', 'secure-custom-module-builder'); ?></h4>
                <ul>
                    <?php foreach ($preview['warnings'] as $warning) : ?>
                        <li><?php echo esc_html($warning); ?></li>
                    <?php endforeach; ?>
                </ul>
            <?php endif; ?>

            <?php if (empty($preview['errors'])) : ?>
                <form method="post">
                    <?php wp_nonce_field('scmb_confirm_import', 'scmb_confirm_nonce'); ?>
                    <input type="hidden" name="import_token" value="<?php echo esc_attr($preview['token']); ?>">

                    <?php if (!empty($preview['scripts'])) : ?>
                        <div class="scmb-import-scripts">
                            <h4><?php esc_html_e('JavaScript in this package', 'secure-custom-module-builder'); ?></h4>
                            <p><?php esc_html_e('These modules contain JavaScript that would run on your site. Only allow it if you trust where this file came from and have read the code.', 'secure-custom-module-builder'); ?></p>
                            <?php foreach ($preview['scripts'] as $script) : ?>
                                <details>
                                    <summary><?php echo esc_html($script['title']); ?></summary>
                                    <pre class="scmb-import-code"><?php echo esc_html($script['js']); ?></pre>
                                </details>
                            <?php endforeach; ?>
                            <p>
                                <label>
                                    <input type="checkbox" name="scmb_approve_js" value="1">
                                    <?php esc_html_e('Allow this JavaScript to run for all visitors', 'secure-custom-module-builder'); ?>
                                </label>
                            </p>
                            <p class="description"><?php esc_html_e('If you leave this unchecked, the JavaScript is imported but runs for administrators only, until an administrator saves the module.', 'secure-custom-module-builder'); ?></p>
                        </div>
                    <?php endif; ?>

                    <?php submit_button(__('Import Modules', 'secure-custom-module-builder'), 'primary', 'scmb_confirm_import', false); ?>
                </form>
            <?php endif; ?>
        </div>
        <?php
    }

    private function render_notice($notice) {
        if (empty($notice['message'])) {
            return;
        }

        $class = 'success' === $notice['type'] ? 'notice-success' : 'notice-error';
        echo '<div class="notice ' . esc_attr($class) . '"><p>' . esc_html($notice['message']) . '</p></div>';
    }

    private function render_result($result) {
        if (empty($result)) {
            return;
        }

        if (!empty($result['failed'])) {
            echo '<div class="notice notice-error"><ul>';
            foreach ($result['errors'] as $error) {
                echo '<li>' . esc_html($error) . '</li>';
            }
            echo '</ul></div>';
            return;
        }

        echo '<div class="notice notice-info"><p>';
        printf(
            /* translators: 1: Created module count, 2: Updated module count, 3: Skipped module count. */
            esc_html__('Created: %1$d. Updated: %2$d. Skipped: %3$d.', 'secure-custom-module-builder'),
            (int) $result['created'],
            (int) $result['updated'],
            (int) $result['skipped']
        );
        echo '</p></div>';

        if (!empty($result['errors'])) {
            echo '<div class="notice ' . (!empty($result['failed']) ? 'notice-error' : 'notice-warning') . '"><ul>';
            foreach ($result['errors'] as $error) {
                echo '<li>' . esc_html($error) . '</li>';
            }
            echo '</ul></div>';
        }
    }

    private function get_modules_for_export($scope, $selected_ids) {
        $args = [
            'post_type' => 'scmb_module',
            'post_status' => 'any',
            'posts_per_page' => -1,
            'orderby' => 'title',
            'order' => 'ASC',
        ];

        if ('specific' === $scope) {
            if (empty($selected_ids)) {
                return [];
            }

            $args['post__in'] = array_filter($selected_ids);
            $args['orderby'] = 'post__in';
        } elseif ('active' === $scope) {
            $args['meta_query'] = [
                [
                    'key' => 'module_status',
                    'value' => '1',
                    'compare' => '=',
                ],
            ];
        }

        return get_posts($args);
    }

    private function get_all_modules() {
        return get_posts([
            'post_type' => 'scmb_module',
            'post_status' => 'any',
            'posts_per_page' => -1,
            'orderby' => 'title',
            'order' => 'ASC',
        ]);
    }

    private function find_module_by_key($module_key) {
        $posts = get_posts([
            'post_type' => 'scmb_module',
            'post_status' => 'any',
            'posts_per_page' => 1,
            'fields' => 'ids',
            'meta_query' => [
                [
                    'key' => 'module_key',
                    'value' => $module_key,
                    'compare' => '=',
                ],
            ],
        ]);

        return !empty($posts) ? (int) $posts[0] : 0;
    }

    /**
     * Resolve the module an import should update.
     *
     * Stable keys are preferred. Replace mode additionally allows an exact title
     * fallback so modules from older/other sites can intentionally overwrite a
     * same-named local module whose key differs or is missing.
     *
     * @param array  $module Import module payload.
     * @param string $module_key Sanitized import module key.
     * @param string $mode Import mode.
     * @return array{id:int,matched_by:string}
     */
    private function resolve_import_match($module, $module_key, $mode) {
        $existing_id = $this->find_module_by_key($module_key);

        if ($existing_id) {
            return [
                'id' => $existing_id,
                'matched_by' => 'key',
            ];
        }

        if ('replace_matching' !== $mode || empty($module['title'])) {
            return [
                'id' => 0,
                'matched_by' => '',
            ];
        }

        $title_matches = $this->find_modules_by_title($module['title']);

        // Several local modules share the title: replacing one of them would be a guess.
        if (count($title_matches) > 1) {
            return [
                'id' => 0,
                'matched_by' => '',
                'ambiguous' => true,
            ];
        }

        return [
            'id' => $title_matches ? $title_matches[0] : 0,
            'matched_by' => $title_matches ? 'title' : '',
        ];
    }

    private function find_module_by_title($title) {
        $matches = $this->find_modules_by_title($title);

        return $matches ? $matches[0] : 0;
    }

    /**
     * Find every module with an exact title.
     *
     * @param string $title Title.
     * @return int[]
     */
    private function find_modules_by_title($title) {
        $posts = get_posts([
            'post_type' => 'scmb_module',
            'post_status' => 'any',
            'posts_per_page' => -1,
            'fields' => 'ids',
            'title' => sanitize_text_field($title),
        ]);

        return array_map('intval', $posts);
    }

    private function get_module_value($post_id, $field_name) {
        if (function_exists('get_field')) {
            return get_field($field_name, $post_id);
        }

        return get_post_meta($post_id, $field_name, true);
    }

    private function update_module_value($post_id, $field_name, $value) {
        $field_key = $this->get_module_field_key($field_name);

        // update_field()/update_post_meta() unslash their input, which would
        // strip backslashes from module code (regexes, escapes) without this.
        $value = wp_slash($value);

        if (function_exists('update_field')) {
            update_field($field_key ?: $field_name, $value, $post_id);
            return;
        }

        update_post_meta($post_id, $field_name, $value);

        if ($field_key) {
            update_post_meta($post_id, '_' . $field_name, $field_key);
        }
    }

    /**
     * Get the ACF field key for a module definition value.
     *
     * Updating by key is important when importing into a fresh site because ACF
     * needs the hidden field reference meta to format repeaters, booleans, images,
     * and other typed fields correctly.
     *
     * @param string $field_name ACF field name.
     * @return string
     */
    private function get_module_field_key($field_name) {
        $field_keys = [
            'module_label' => 'field_module_label',
            'module_key' => 'field_module_key',
            'module_category' => 'field_module_category',
            'module_icon' => 'field_module_icon',
            'module_description' => 'field_module_description',
            'module_preview_image' => 'field_module_preview_image',
            'module_status' => 'field_module_status',
            'module_single_instance' => 'field_module_single_instance',
            'module_compact_code' => 'field_module_compact_code',
            'module_html' => 'field_module_html',
            'module_css' => 'field_module_css',
            'module_js' => 'field_module_js',
            'module_fields' => 'field_module_fields',
        ];

        return isset($field_keys[$field_name]) ? $field_keys[$field_name] : '';
    }

    private function sanitize_module_key($key) {
        $key = sanitize_title((string) $key);
        return preg_replace('/[^a-z0-9-]/', '', $key);
    }

    private function make_unique_module_key($module_key) {
        $base = $this->sanitize_module_key($module_key);
        $candidate = $base;
        $suffix = 2;

        while ($this->find_module_by_key($candidate)) {
            $candidate = $base . '-' . $suffix;
            $suffix++;
        }

        return $candidate;
    }

    private function sanitize_post_status($status) {
        $status = sanitize_key($status);
        return in_array($status, ['publish', 'draft', 'pending', 'private'], true) ? $status : 'publish';
    }

    private function get_import_transient_key($token) {
        return $this->transient_prefix . get_current_user_id() . '_' . $token;
    }
}
