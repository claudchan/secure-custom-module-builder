<?php
/**
 * Plugin Name: Secure Custom Module Builder (SCMB)
 * Plugin URI: https://github.com/claudchan/secure-custom-module-builder
 * Update URI: https://github.com/claudchan/secure-custom-module-builder
 * Description: Build custom Gutenberg blocks with a visual interface - like HubSpot modules for WordPress
 * Version: 1.0.32
 * Tested up to: 7.1.2
 * Author: Claud Chan
 * Author URI: https://github.com/claudchan
 * License: GPL v2 or later
 * Text Domain: secure-custom-module-builder
 * Requires at least: 6.0
 * Requires PHP: 8.5
 */

// Exit if accessed directly
if (!defined('ABSPATH')) {
    exit;
}

/**
 * Checks if a fields plugin with the ACF Blocks/Repeater APIs SCMB depends on is active.
 *
 * The free Advanced Custom Fields plugin shares its `ACF` class and its
 * get_field()/acf_add_local_field_group() functions with Secure Custom Fields and
 * ACF PRO, but does not implement acf_register_block_type() or the Repeater field
 * type that SCMB's block registration and Module Fields UI require - both are
 * gated to SCF and ACF PRO. Checking for acf_register_block_type() specifically
 * (the same guard used in SCMB_Blocks::register_blocks()) is what actually tells
 * free ACF apart from a working dependency.
 *
 * @return bool
 */
function scmb_has_acf_dependency() {
    return function_exists( 'acf_register_block_type' );
}

/**
 * Deactivates SCMB if no ACF-compatible fields plugin is active.
 */
function scmb_check_for_acf_dependency() {
    if ( ! scmb_has_acf_dependency() ) {

        // Deactivate the plugin.
        deactivate_plugins( plugin_basename( __FILE__ ) );

        // Add a notice to the admin dashboard.
        add_action( 'admin_notices', 'scmb_acf_missing_notice' );

    }
}
add_action( 'admin_init', 'scmb_check_for_acf_dependency' );


/**
 * Displays an admin notice if a working fields plugin is not active.
 */
function scmb_acf_missing_notice() {
    $plugin_name = '<strong>' . esc_html__( 'Secure Custom Module Builder', 'secure-custom-module-builder' ) . '</strong>';
    $scf_link    = esc_url( 'https://wordpress.org/plugins/secure-custom-fields/' );
    $message     = sprintf(
        /* translators: 1: Plugin name, 2: Secure Custom Fields plugin link. */
        esc_html__( '%1$s has been deactivated. It requires %2$s or ACF PRO. The free Advanced Custom Fields plugin does not include the Blocks and Repeater features this plugin depends on.', 'secure-custom-module-builder' ),
        $plugin_name,
        '<a href="' . $scf_link . '" target="_blank" rel="noopener noreferrer">' . esc_html__( 'Secure Custom Fields', 'secure-custom-module-builder' ) . '</a>'
    );
    ?>
    <div class="notice notice-error is-dismissible">
        <p><?php echo wp_kses( $message, [ 'strong' => [], 'a' => [ 'href' => true, 'target' => true, 'rel' => true ] ] ); ?></p>
    </div>
    <?php
}

// Define plugin constants
define('SCMB_VERSION', '1.0.32');
define('SCMB_PLUGIN_DIR', plugin_dir_path(__FILE__));
define('SCMB_PLUGIN_URL', plugin_dir_url(__FILE__));
define('SCMB_PLUGIN_FILE', __FILE__);

/**
 * Main SCMB Class
 */
class Secure_Custom_Module_Builder {
    
    private static $instance = null;
    
    /**
     * Get singleton instance
     */
    public static function get_instance() {
        if (null === self::$instance) {
            self::$instance = new self();
        }
        return self::$instance;
    }
    
    /**
     * Constructor
     */
    private function __construct() {
        $this->includes();
        $this->init_hooks();
    }
    
    /**
     * Include required files
     */
    private function includes() {
        require_once SCMB_PLUGIN_DIR . 'includes/class-scmb-github-updater.php';
        require_once SCMB_PLUGIN_DIR . 'includes/class-scmb-post-type.php';
        require_once SCMB_PLUGIN_DIR . 'includes/class-scmb-admin.php';
        require_once SCMB_PLUGIN_DIR . 'includes/class-scmb-builder.php';
        require_once SCMB_PLUGIN_DIR . 'includes/class-scmb-import-export.php';
        require_once SCMB_PLUGIN_DIR . 'includes/class-scmb-blocks.php';
        require_once SCMB_PLUGIN_DIR . 'includes/class-scmb-renderer.php';
        require_once SCMB_PLUGIN_DIR . 'includes/class-scmb-url-search.php';
        require_once SCMB_PLUGIN_DIR . 'includes/class-scmb-insights.php';
    }
    
    /**
     * Initialize WordPress hooks
     */
    private function init_hooks() {
        add_action('plugins_loaded', [$this, 'init']);
        register_activation_hook(__FILE__, [$this, 'activate']);
        register_deactivation_hook(__FILE__, [$this, 'deactivate']);
    }
    
    /**
     * Initialize plugin
     * Note: ACF dependency is checked on admin_init via scmb_check_for_acf_dependency()
     */
    public function init() {
        // Initialize components
        SCMB_Post_Type::get_instance();
        SCMB_Insights::get_instance();
        SCMB_Admin::get_instance();
        SCMB_Builder::get_instance();
        SCMB_Import_Export::get_instance();
        SCMB_Blocks::get_instance();
        SCMB_Renderer::get_instance();
        SCMB_Url_Search::get_instance();
    }

    /**
     * Plugin activation
     */
    public function activate() {
        // Flush rewrite rules
        flush_rewrite_rules();
    }
    
    /**
     * Plugin deactivation
     */
    public function deactivate() {
        flush_rewrite_rules();
    }
    

}

/**
 * Initialize the plugin
 */
function scmb() {
    return Secure_Custom_Module_Builder::get_instance();
}

// Start the plugin
scmb();

new SCMB_GitHub_Updater(
    array(
        'plugin_slug'    => 'secure-custom-module-builder',
        'plugin_file'    => SCMB_PLUGIN_FILE,
        'plugin_version' => SCMB_VERSION,
        'repo_owner'     => 'claudchan',
        'repo_name'      => 'secure-custom-module-builder',
    )
);

/**
 * Enqueue scripts for the plugins page
 */
function scmb_enqueue_admin_scripts( $hook_suffix ) {
    // Only load on plugins page
    if ( 'plugins.php' !== $hook_suffix ) {
        return;
    }

    // Check if an ACF-compatible fields plugin is missing.
    if ( scmb_has_acf_dependency() ) {
        return;
    }

    wp_enqueue_script(
        'scmb-disable-activation',
        SCMB_PLUGIN_URL . 'assets/js/disable-activation.js',
        [],
        SCMB_VERSION,
        true
    );
}
add_action( 'admin_enqueue_scripts', 'scmb_enqueue_admin_scripts' );
