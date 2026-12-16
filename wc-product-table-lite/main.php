<?php
/*
 * Plugin Name: WooCommerce Product Table Lite
 * Plugin URI: https://wcproducttable.com/
 * Description: Display your WooCommerce products in beautiful table and list layouts that are mobile responsive and fully customizable.
 * Author: WP Titan Labs
 * Author URI: https://wcproducttable.com/
 * Version: 5.8.6
 * Requires Plugins: woocommerce
 *
 * WC requires at least: 10.0.0
 * WC tested up to: 11.3.2
 *
 * Text Domain: wc-product-table-pro
 * Domain Path: /languages/
 */

if (!defined('ABSPATH')) {
  exit; // Exit if accessed directly
}

define('WCPT_DEV', false);

define('WCPT_VERSION', '5.8.6');
define('WCPT_PLUGIN_PATH', plugin_dir_path(__FILE__));
define('WCPT_PLUGIN_URL', plugin_dir_url(__FILE__));
define('WCPT_TEXT_DOMAIN', 'wc-product-table-pro');

/**
 * Version of the plugin's capability set. Bump this when the cap list in
 * `wcpt_get_plugin_caps()` changes so existing installs grant the new caps
 * on the next request. Until it changes, role caps are left untouched so
 * site-owner customisations (e.g. via User Role Editor) are respected.
 */
if (!defined('WCPT_CAPS_VERSION')) {
  define('WCPT_CAPS_VERSION', 1);
}

require_once(WCPT_PLUGIN_PATH . 'update.php');

// suggest to deactivate Lite if PRO is installed
add_action('admin_notices', 'wcpt_suggest_uninstall_lite');
function wcpt_suggest_uninstall_lite()
{
  if (
    FALSE !== strpos(dirname(__FILE__), 'wc-product-table-lite') && // if this is lite...
    file_exists(WP_PLUGIN_DIR . '/wc-product-table-pro/main.php') // ...and pro is installed
  ) { // ...suggest deactivating this
    $class = 'notice notice-warning';
    $message = 'Please deactivate the \'Product Table and List Builder for WooCommerce\' plugin before activating the \'WooCommerce Product Table PRO\' plugin to avoid conflict errors.';
    printf('<div class="%1$s"><p>%2$s</p></div>', esc_attr($class), esc_html($message));
  }
}

// Show admin notice for plugin name change uptill v4.8
add_action('admin_notices', 'wcpt_name_change_notice');
function wcpt_name_change_notice()
{
  // Only show notice for versions below 4.8.0
  if (version_compare(WCPT_VERSION, '4.8.0', '>=')) {
    return;
  }

  // Check if notice was already dismissed
  if (get_option('wcpt_name_change_notice_dismissed')) {
    return;
  }

  $edition = FALSE !== strpos(dirname(__FILE__), 'wc-product-table-lite') ? 'LITE' : 'PRO';

  ?>
  <div class="notice notice-info is-dismissible" id="wcpt-name-change-notice">
    <p>
      <?php _e('The plugin "WooCommerce Product Table ' . $edition . '" has been renamed to "Product Table and List Builder for WooCommerce ' . $edition . '" by the plugin author. Core functionality remains the same.', 'wc-product-table-pro'); ?>
    </p>
  </div>

  <script>
    jQuery(document).ready(function ($) {
      $(document).on('click', '#wcpt-name-change-notice .notice-dismiss', function () {
        $.ajax({
          url: ajaxurl,
          data: {
            action: 'wcpt_dismiss_name_change_notice'
          }
        });
      });
    });
  </script>
  <?php
}

// Ajax handler to dismiss the notice
add_action('wp_ajax_wcpt_dismiss_name_change_notice', 'wcpt_dismiss_name_change_notice');
function wcpt_dismiss_name_change_notice()
{
  update_option('wcpt_name_change_notice_dismissed', true);
  wp_die();
}

// Feature guides for new users — All Product Tables list screen only
add_action('admin_notices', 'wcpt_feature_guides_notice');
function wcpt_feature_guides_notice()
{
  if (get_option('wcpt_feature_guides_notice_dismissed')) {
    return;
  }

  global $pagenow;
  if ($pagenow !== 'edit.php') {
    return;
  }

  if (
    empty($_GET['post_type']) ||
    sanitize_key(wp_unslash($_GET['post_type'])) !== 'wc_product_table'
  ) {
    return;
  }

  if (!empty($_GET['page'])) {
    return;
  }

  if (!current_user_can(WCPT_CAP)) {
    return;
  }

  $tutorials_url = 'https://wcproducttable.com/tutorials';
  $change_text_doc_url = 'https://wcproducttable.com/documentation/changing-the-text-in-the-product-table-and-translation-support';
  $archive_doc_url = 'https://wcproducttable.com/documentation/enable-archive-override';
  $shortcode_doc_url = 'https://wcproducttable.com/documentation/shortcode-attribute';
  $reduce_tables_doc_url = 'https://wcproducttable.com/documentation/reduce-tables-and-work-required';

  $dismiss_nonce = wp_create_nonce('wcpt_dismiss_feature_guides_notice');
  ?>
  <div class="notice notice-info is-dismissible" id="wcpt-feature-guides-notice">
    <p><strong><?php esc_html_e('Helpful guides for new users:', 'wc-product-table-pro'); ?></strong></p>
    <ul style="list-style: disc; margin: 0.5em 0 0.5em 1.25em;">
      <li>
        <?php
        echo sprintf(
          /* translators: %s: linked phrase "(see tutorials)" */
          __('Customize your product table/list design and content: %s', 'wc-product-table-pro'),
          '<a href="' . esc_url($tutorials_url) . '" target="_blank" rel="noopener noreferrer">' . esc_html__('see tutorials', 'wc-product-table-pro') . '</a> 🔗‍️'
        );
        ?>
      </li>
      <li>
        <?php
        echo sprintf(
          /* translators: %s: linked phrase "(see doc)" */
          __('Change the text in the product table and support for translation: %s', 'wc-product-table-pro'),
          '<a href="' . esc_url($change_text_doc_url) . '" target="_blank" rel="noopener noreferrer">' . esc_html__('see doc', 'wc-product-table-pro') . '</a> 🔗‍️'
        );
        ?>
      </li>
      <li>
        <?php
        echo sprintf(
          /* translators: %s: linked phrase "(see doc)" */
          __('Automatically show product table/list on shop/category pages: %s', 'wc-product-table-pro'),
          '<a href="' . esc_url($archive_doc_url) . '" target="_blank" rel="noopener noreferrer">' . esc_html__('see doc', 'wc-product-table-pro') . '</a> 🔗‍️'
        );
        ?>
      </li>
      <li>
        <?php
        echo sprintf(
          /* translators: %s: linked phrase "(see doc)" */
          __('Quickly generate new tables with shortcut options that modify the query: %s', 'wc-product-table-pro'),
          '<a href="' . esc_url($shortcode_doc_url) . '" target="_blank" rel="noopener noreferrer">' . esc_html__('see doc', 'wc-product-table-pro') . '</a> 🔗‍️'
        );
        ?>
      </li>
      <li>
        <?php
        echo sprintf(
          /* translators: %s: linked phrase "(see doc)" */
          __('Reduce the number of tables/lists you require on your site with these tips: %s', 'wc-product-table-pro'),
          '<a href="' . esc_url($reduce_tables_doc_url) . '" target="_blank" rel="noopener noreferrer">' . esc_html__('see doc', 'wc-product-table-pro') . '</a> 🔗‍️'
        );
        ?>
      </li>
    </ul>
  </div>
  <script>
    jQuery(function ($) {
      $(document).on('click', '#wcpt-feature-guides-notice .notice-dismiss', function () {
        $.post(ajaxurl, {
          action: 'wcpt_dismiss_feature_guides_notice',
          nonce: '<?php echo esc_js($dismiss_nonce); ?>'
        });
      });
    });
  </script>
  <?php
}

add_action('wp_ajax_wcpt_dismiss_feature_guides_notice', 'wcpt_dismiss_feature_guides_notice');
function wcpt_dismiss_feature_guides_notice()
{
  check_ajax_referer('wcpt_dismiss_feature_guides_notice', 'nonce');

  if (!current_user_can(WCPT_CAP)) {
    wp_die('', '', array('response' => 403));
  }

  update_option('wcpt_feature_guides_notice_dismissed', true);
  wp_die();
}

/**
 * Count product table posts excluding trash and auto-draft.
 */
function wcpt_count_product_tables_for_admin_notices()
{
  $counts = wp_count_posts('wc_product_table');
  if (!is_object($counts)) {
    return 0;
  }

  $total = 0;
  foreach ($counts as $status => $num) {
    if (in_array($status, array('trash', 'auto-draft'), true)) {
      continue;
    }
    $total += (int) $num;
  }

  return $total;
}

// Nudge when many tables exist — reuse tables + shortcode options (All Product Tables list only)
add_action('admin_notices', 'wcpt_reduce_tables_notice');
function wcpt_reduce_tables_notice()
{
  if (get_option('wcpt_reduce_tables_notice_dismissed')) {
    return;
  }

  global $pagenow;
  if ($pagenow !== 'edit.php') {
    return;
  }

  if (
    empty($_GET['post_type']) ||
    sanitize_key(wp_unslash($_GET['post_type'])) !== 'wc_product_table'
  ) {
    return;
  }

  if (!empty($_GET['page'])) {
    return;
  }

  if (!current_user_can(WCPT_CAP)) {
    return;
  }

  if (wcpt_count_product_tables_for_admin_notices() <= 4) {
    return;
  }

  $doc_url = 'https://wcproducttable.com/documentation/reduce-tables-and-work-required';
  $dismiss_nonce = wp_create_nonce('wcpt_dismiss_reduce_tables_notice');
  ?>
  <div class="notice notice-info is-dismissible" id="wcpt-reduce-tables-notice">
    <p><strong><?php esc_html_e('You might not need this many tables', 'wc-product-table-pro'); ?></strong></p>
    <p>
      <?php esc_html_e('We have a little tip to help you save time and effort while creating your product tables/lists. You don\'t have to keep creating new tables to show different groups of products. We provide multiple facilities to help you reduce the number of tables required on your site and thereby reduce the work invovled in maintining your tables.', 'wc-product-table-pro'); ?>
    </p>
    <p>
      <?php
      echo wp_kses_post(
        sprintf(
          /* translators: %1$s: opening anchor, %2$s: closing anchor — “Reduce tables” documentation */
          __('%1$sRead: Reduce tables — reuse layouts and tweak the product query%2$s', 'wc-product-table-pro'),
          '<a href="' . esc_url($doc_url) . '" target="_blank" rel="noopener noreferrer">',
          '</a>'
        )
      );
      ?>
    </p>
  </div>
  <script>
    jQuery(function ($) {
      $(document).on('click', '#wcpt-reduce-tables-notice .notice-dismiss', function () {
        $.post(ajaxurl, {
          action: 'wcpt_dismiss_reduce_tables_notice',
          nonce: '<?php echo esc_js($dismiss_nonce); ?>'
        });
      });
    });
  </script>
  <?php
}

add_action('wp_ajax_wcpt_dismiss_reduce_tables_notice', 'wcpt_dismiss_reduce_tables_notice');
function wcpt_dismiss_reduce_tables_notice()
{
  check_ajax_referer('wcpt_dismiss_reduce_tables_notice', 'nonce');

  if (!current_user_can(WCPT_CAP)) {
    wp_die('', '', array('response' => 403));
  }

  update_option('wcpt_reduce_tables_notice_dismissed', true);
  wp_die();
}

// Set plugin install timestamp once; used for delayed rating request.
add_action('admin_init', 'wcpt_maybe_set_install_timestamp');
function wcpt_maybe_set_install_timestamp()
{
  if (!get_option('wcpt_installed_at')) {
    add_option('wcpt_installed_at', time(), '', false);
  }
}

// Rating request notice (shown after 7 days of usage).
add_action('admin_notices', 'wcpt_rating_request_notice');
function wcpt_rating_request_notice()
{
  if (!is_admin() || !current_user_can(WCPT_CAP)) {
    return;
  }

  if (get_option('wcpt_rating_notice_dismissed')) {
    return;
  }

  $installed_at = (int) get_option('wcpt_installed_at', 0);
  if (!$installed_at || (time() - $installed_at) < WEEK_IN_SECONDS) {
    return;
  }

  $remind_after = (int) get_option('wcpt_rating_notice_remind_after', 0);
  if ($remind_after && time() < $remind_after) {
    return;
  }

  if (function_exists('get_current_screen')) {
    $screen = get_current_screen();
    $screen_id = isset($screen->id) ? (string) $screen->id : '';

    if (strpos($screen_id, 'wc_product_table') === false) {
      return;
    }
  }

  $review_url = 'https://wordpress.org/support/plugin/wc-product-table-lite/reviews/?filter=5#new-post';
  $dismiss_nonce = wp_create_nonce('wcpt_handle_rating_notice');
  ?>
  <div class="notice notice-success is-dismissible" id="wcpt-rating-request-notice">
    <div style="padding:10px 0;">
      <p style="margin:0 0 10px;">
        <strong><?php esc_html_e("Thanks for using Product Table & List Builder!  👋", 'wc-product-table-pro'); ?></strong>
      </p>
      <p style="max-width:980px; text-wrap: balance;">
        <?php esc_html_e("We truly hope our plugin has made your WooCommerce experience more fruitful and enjoyable! 😊 If you've had a great experience please consider leaving us a 5-star review ⭐️ as your support fuels our motivation to keep improving.", 'wc-product-table-pro'); ?>
      </p>
      <p style="margin:0;display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <a href="<?php echo esc_url($review_url); ?>" target="_blank" rel="noopener noreferrer"
          class="button button-primary wcpt-rating-request-rate">
          <?php esc_html_e("Yes! I'll leave a 5-star review ✨", 'wc-product-table-pro'); ?>
        </a>
        <button type="button" class="button button-secondary wcpt-rating-request-later">
          <?php esc_html_e('Remind me later', 'wc-product-table-pro'); ?>
        </button>
        <button type="button" class="button-link wcpt-rating-request-dismiss" style="color:#777;">
          <?php esc_html_e('No thanks', 'wc-product-table-pro'); ?>
        </button>
      </p>
      <p style="margin-top:10px;color:#666;font-size:13px;max-width:850px;">
        <?php esc_html_e('If you ever need help, or have feedback reach out to us – we reply to every message!', 'wc-product-table-pro'); ?>
        <br>
        <a href="https://wcproducttable.com/support" target="_blank"
          rel="noopener noreferrer"><?php esc_html_e('Contact Support', 'wc-product-table-pro'); ?> 🔗‍️
        </a>
      </p>
    </div>
  </div>
  <script>
    jQuery(function ($) {
      var $notice = $('#wcpt-rating-request-notice');

      if (!$notice.length) {
        return;
      }

      function wcptHandleRatingNotice(actionType) {
        $.post(ajaxurl, {
          action: 'wcpt_handle_rating_notice',
          nonce: '<?php echo esc_js($dismiss_nonce); ?>',
          notice_action: actionType
        });
      }

      $(document).on('click', '#wcpt-rating-request-notice .notice-dismiss', function () {
        wcptHandleRatingNotice('later');
      });

      $(document).on('click', '#wcpt-rating-request-notice .wcpt-rating-request-later', function () {
        wcptHandleRatingNotice('later');
        $notice.slideUp(120);
      });

      $(document).on('click', '#wcpt-rating-request-notice .wcpt-rating-request-dismiss', function (e) {
        e.preventDefault();
        wcptHandleRatingNotice('dismiss');
        $notice.slideUp(120);
      });

      $(document).on('click', '#wcpt-rating-request-notice .wcpt-rating-request-rate', function () {
        wcptHandleRatingNotice('rated');
      });
    });
  </script>
  <?php
}

add_action('wp_ajax_wcpt_handle_rating_notice', 'wcpt_handle_rating_notice');
function wcpt_handle_rating_notice()
{
  check_ajax_referer('wcpt_handle_rating_notice', 'nonce');

  if (!current_user_can(WCPT_CAP)) {
    wp_die('', '', array('response' => 403));
  }

  $notice_action = !empty($_POST['notice_action']) ? sanitize_key(wp_unslash($_POST['notice_action'])) : '';

  if (in_array($notice_action, array('rated', 'dismiss'), true)) {
    update_option('wcpt_rating_notice_dismissed', 1);
    delete_option('wcpt_rating_notice_remind_after');
    wp_die();
  }

  update_option('wcpt_rating_notice_remind_after', time() + WEEK_IN_SECONDS);
  wp_die();
}

/**
 * WooCommerce product archive contexts (shop, taxonomies, search) — used for Lite admin nudge.
 */
function wcpt_is_wc_product_archive_page()
{
  if (!class_exists('WooCommerce') || !function_exists('is_shop')) {
    return false;
  }

  if (is_shop() && !is_search()) {
    return true;
  }

  if (is_product_category()) {
    return true;
  }

  if (is_product_tag()) {
    return true;
  }

  if (taxonomy_exists('product_brand') && is_tax('product_brand')) {
    return true;
  }

  if (
    function_exists('taxonomy_is_product_attribute') &&
    taxonomy_is_product_attribute(get_query_var('taxonomy', ''))
  ) {
    return true;
  }

  if (is_product_taxonomy() && !is_product_category()) {
    return true;
  }

  if (is_search()) {
    return true;
  }

  return false;
}

/**
 * Front-end notice for Lite: regular [product_table] on archives (not PRO archive integration).
 */
function wcpt_get_lite_archive_admin_notice_html()
{
  $doc_url = 'https://wcproducttable.com/documentation/enable-archive-override';
  $nonce = wp_create_nonce('wcpt_dismiss_lite_archive_admin_notice');
  $ajax_url = admin_url('admin-ajax.php');

  ob_start();
  ?>
  <div class="wcpt-lite-archive-admin-notice"
    style="position:relative;border-left:4px solid #2271b1;background:#f0f6fc;padding:12px 40px 12px 14px;margin:0 0 1em;font-size:14px;line-height:1.5;">
    <p style="margin:0 0 8px;">
      <strong><?php esc_html_e('Administrator notice', 'wc-product-table-pro'); ?></strong>
      —
      <?php esc_html_e('This message is private and only appears while you are logged in as a site administrator.', 'wc-product-table-pro'); ?>
    </p>
    <p style="margin:0;">
      <?php
      echo wp_kses_post(
        sprintf(
          /* translators: %1$s: opening anchor, %2$s: closing anchor — archive override documentation */
          __('With the PRO version, product tables can be placed automatically on WooCommerce archive pages — Shop, category, search, and more. %1$sRead the archive override guide%2$s.', 'wc-product-table-pro'),
          '<a href="' . esc_url($doc_url) . '" target="_blank" rel="noopener noreferrer">',
          '</a>'
        )
      );
      ?>
    </p>
    <button type="button" class="wcpt-lite-archive-admin-notice__dismiss"
      aria-label="<?php esc_attr_e('Dismiss this notice', 'wc-product-table-pro'); ?>"
      style="position:absolute;top:8px;right:8px;padding:0;border:0;background:transparent;cursor:pointer;font-size:20px;line-height:1;color:#787c82;">&times;</button>
  </div>
  <script>
    (function () {
      document.addEventListener('click', function (e) {
        var btn = e.target.closest('.wcpt-lite-archive-admin-notice__dismiss');
        if (!btn) {
          return;
        }
        e.preventDefault();
        var wrap = btn.closest('.wcpt-lite-archive-admin-notice');
        if (!wrap || !wrap.parentNode) {
          return;
        }
        var fd = new FormData();
        fd.append('action', 'wcpt_dismiss_lite_archive_admin_notice');
        fd.append('nonce', '<?php echo esc_js($nonce); ?>');
        fetch('<?php echo esc_url($ajax_url); ?>', { method: 'POST', body: fd, credentials: 'same-origin' });
        wrap.parentNode.removeChild(wrap);
      });
    })();
  </script>
  <?php
  return ob_get_clean();
}

add_action('wp_ajax_wcpt_dismiss_lite_archive_admin_notice', 'wcpt_dismiss_lite_archive_admin_notice');
function wcpt_dismiss_lite_archive_admin_notice()
{
  check_ajax_referer('wcpt_dismiss_lite_archive_admin_notice', 'nonce');

  if (!is_user_logged_in() || !current_user_can('manage_options')) {
    wp_die('', '', array('response' => 403));
  }

  update_user_meta(get_current_user_id(), 'wcpt_lite_archive_admin_notice_dismissed', '1');
  wp_die();
}

// get / cache global settings 
function wcpt_get_settings_data($ctx = 'view')
{
  wcpt_ensure_default_settings();

  if ($ctx !== 'edit') {
    $ctx = 'view';
  }

  global $wcpt_settings; // assumes $ctx remains same for script

  if (
    empty($wcpt_settings) ||
    empty($wcpt_settings['ctx']) ||
    $wcpt_settings['ctx'] !== $ctx
  ) {
    if (!$wcpt_settings = wcpt_update_settings_data()) {
      $table_data = json_decode(stripslashes(get_option('wcpt_settings', '')), true);
      $wcpt_settings = apply_filters('wcpt_settings', $table_data, $ctx);
    }

    $wcpt_settings['ctx'] = $ctx;
  }

  return $wcpt_settings;
}

/* upload initial plugin data */
function wcpt_ensure_default_settings()
{
  if (!get_option('wcpt_settings')) {
    update_option(
      'wcpt_settings',
      addslashes(
        json_encode(
          array(
            'version' => WCPT_VERSION,
            'timestamp' => time(),

            'pro_license' => array(
              'key' => '',
            ),

            'archive_override' => array(
              'override_method' => 'off',

              'default' => '',
              'shop' => 'default',
              'search' => '',

              'category' => array(
                'default' => 'default',
                'other_rules' => array(
                  array(
                    'category' => array(),
                    'table_id' => '',
                  ),
                ),
              ),

              'attribute' => array(
                'default' => 'default',
                'other_rules' => array(
                  array(
                    'attribute' => array(),
                    'table_id' => '',
                  ),
                ),
              ),

              'tag' => array(
                'default' => 'default',
                'other_rules' => array(
                  array(
                    'tag' => array(),
                    'table_id' => '',
                  ),
                ),
              ),

            ),

            'cart_widget' => array(
              'toggle' => 'enabled',
              'r_toggle' => 'enabled',
              'link' => 'cart',
              'cost_source' => 'subtotal',
              'include_shipping' => 'yes',
              'labels' => array(
                'item' => "en_US: Item\r\nfr_FR: Article",
                'items' => "en_US: Items\r\nfr_FR: Articles",
                'view_cart' => "en_US: View Cart\r\nfr_FR: Voir le panier",
                'extra_charges' => "en_US: Extra charges may apply\r\nfr_FR: Les taxes peuvent s'appliquer",
              ),
              'style' => array(
                'background-color' => '',
                'border-color' => '',
                'bottom' => '',
              ),
            ),

            'modals' => array(
              'filter_layout' => 'combobox',
              'labels' => array(
                'filters' => "en_US: Filters\r\nfr_FR: Filtres",
                'sort' => "en_US: Sort results\r\nfr_FR: Trier les résultats",
                'reset' => "en_US: Reset\r\nfr_FR: Rafraîchir",
                'apply' => "en_US: Apply\r\nfr_FR: Appliquer",
              ),
            ),

            'no_results' => array(
              'label' => 'No results found. [link]Clear filters[/link] and try again?',
            ),

            'search' => $GLOBALS['WCPT_SEARCH_DATA'],
            'checkbox_trigger' => $GLOBALS['WCPT_CHECKBOX_TRIGGER_DATA'],

            'manage_scripts' => array(
              'mode' => 'do_nothing',
              'include_urls' => '',
              'exclude_urls' => '',
            ),

            'filter_urls' => wcpt_readable_urls_defaults(),
          )
        )
      ),
      false
    );
  }

}

function wcpt_readable_urls_defaults()
{
  return array(
    // PRO fresh installs / resets start enabled; Lite stays off.
    'enabled' => defined('WCPT_PRO') ? 'enabled' : 'disabled',
    'multi_format' => 'repeat',
    'aliases' => '',
    'prefix_mode' => 'when_multiple',
    'include_sort' => 'on',
    'legacy' => 'tidy',
  );
}

// ensure filter_urls settings exist (UI is free; runtime is PRO)
add_filter('wcpt_settings', 'wcpt_settings__filter_urls');
function wcpt_settings__filter_urls($data)
{
  $defaults = wcpt_readable_urls_defaults();

  if (empty($data['filter_urls']) || !is_array($data['filter_urls'])) {
    $data['filter_urls'] = $defaults;
  } else {
    $data['filter_urls'] = array_merge($defaults, $data['filter_urls']);
  }

  if (empty($data['filter_urls']['include_sort']) || $data['filter_urls']['include_sort'] !== 'off') {
    $data['filter_urls']['include_sort'] = 'on';
  } else {
    $data['filter_urls']['include_sort'] = 'off';
  }

  // Lite cannot use this facility — keep it disabled even after reset/import.
  if (!defined('WCPT_PRO')) {
    $data['filter_urls']['enabled'] = 'disabled';
  }

  return $data;
}

// ensure manage_scripts settings exist on existing installs
add_filter('wcpt_settings', 'wcpt_settings__manage_scripts');
function wcpt_settings__manage_scripts($data)
{
  $defaults = array(
    'mode' => 'do_nothing',
    'include_urls' => '',
    'exclude_urls' => '',
  );

  // migrate previous dequeue_assets setting if present
  if (
    empty($data['manage_scripts']) &&
    !empty($data['dequeue_assets']) &&
    is_array($data['dequeue_assets'])
  ) {
    $data['manage_scripts'] = array(
      'mode' => !empty($data['dequeue_assets']['urls']) ? 'exclude' : 'do_nothing',
      'include_urls' => '',
      'exclude_urls' => !empty($data['dequeue_assets']['urls']) ? $data['dequeue_assets']['urls'] : '',
    );
    unset($data['dequeue_assets']);
  }

  if (empty($data['manage_scripts']) || !is_array($data['manage_scripts'])) {
    $data['manage_scripts'] = $defaults;
  } else {
    $data['manage_scripts'] = array_merge($defaults, $data['manage_scripts']);
  }

  return $data;
}

add_filter('wcpt_settings', 'wcpt_settings__cart_widget');
function wcpt_settings__cart_widget($data)
{
  $defaults = array(
    'toggle' => 'enabled',
    'r_toggle' => 'enabled',
    'link' => 'cart',
    'cost_source' => 'subtotal',
    'include_shipping' => 'yes',
  );

  if (empty($data['cart_widget']) || !is_array($data['cart_widget'])) {
    $data['cart_widget'] = $defaults;
  } else {
    $data['cart_widget'] = array_merge($defaults, $data['cart_widget']);
  }

  return $data;
}

$WCPT_CHECKBOX_TRIGGER_DATA = array(
  'toggle' => 'enabled',
  'r_toggle' => 'enabled',
  'link' => '',
  'labels' => array(
    'label' => "en_US: Add selected ([n]) to cart\r\nfr_FR: Ajouter des produits ([n]) au panier",
  ),
  'style' => array(
    'background-color' => '',
    'border-color' => '',
    'color' => '',
  ),
);

/* load plugin textdomain. */
add_action('plugins_loaded', 'wcpt_load_textdomain');
function wcpt_load_textdomain()
{
  load_plugin_textdomain(WCPT_TEXT_DOMAIN, false, basename(dirname(__FILE__)) . '/languages');
}

/* register wc-product-table custom post type */
add_action('init', 'wcpt_register_post_type');
function wcpt_register_post_type()
{
  register_post_type(
    'wc_product_table',
    array(
      'labels' => array(
        'name' => __('WooCommerce Product Table ' . (defined('WCPT_PRO') ? 'PRO' : 'Lite'), 'wc-product-table'),
        'singular_name' => __('Product Table', 'wc-product-table'),
        'menu_name' => __('Product Tables', 'wc-product-table'),
        'add_new' => __('Add New Table', 'wc-product-table'),
        'add_new_item' => __('Add New Table', 'wc-product-table'),
        'new_item' => __('New Product Table', 'wc-product-table'),
        'edit_item' => __('Edit Product Table', 'wc-product-table'),
        'view_item' => __('View Product Table', 'wc-product-table'),
        'all_items' => __('All Product Tables', 'wc-product-table'),
        'search_items' => __('Search Product Tables', 'wc-product-table'),
        'not_found' => __('No product tables found.', 'wc-product-table'),
      ),
      'description' => __('Easily display your WooCommerce products in responsive tables.', 'wc-product-table'),
      'public' => true,
      'has_archive' => false,
      'menu_icon' => 'dashicons-editor-justify',
      'rewrite' => array('slug' => 'product-table'), // @TODO: change to 'wc-product-table'
      'capability_type' => 'wc_product_table',
      'map_meta_cap' => true,
      'supports' => array(),
      'hierarchical' => false,
      'show_in_nav_menus' => true,
      'show_in_admin_bar' => true,
      'publicly_queryable' => true,
      'exclude_from_search' => true,
      'can_export' => true,
      'show_in_rest' => true,
    )
  );
}

// Keep table posts out of the core XML sitemap (wp-sitemap.xml).
add_filter('wp_sitemaps_post_types', 'wcpt_exclude_post_type_from_sitemap');
function wcpt_exclude_post_type_from_sitemap($post_types)
{
  unset($post_types['wc_product_table']);
  return $post_types;
}

/**
 * The list of capabilities the plugin needs in order to manage product tables.
 */
function wcpt_get_plugin_caps()
{
  return array(
    'create_wc_product_tables',
    'edit_wc_product_table',
    'edit_wc_product_tables',
    'edit_others_wc_product_tables',
    'edit_published_wc_product_tables',
    'publish_wc_product_tables',
    'read_wc_product_table',
    'read_private_wc_product_tables',
    'delete_wc_product_table',
    'delete_wc_product_tables',
    'delete_published_wc_product_tables',
    'delete_others_wc_product_tables',
  );
}

/**
 * The default set of roles that receive the plugin's capabilities.
 *
 * Filterable via `wcpt_roles_with_caps` so site owners can opt-in additional
 * roles (e.g. a custom 'store_owner') or remove a default from the list
 * without forking the plugin.
 *
 * @return string[] Role slugs.
 */
function wcpt_get_default_capped_roles()
{
  return (array) apply_filters('wcpt_roles_with_caps', array('administrator', 'shop_manager'));
}

/**
 * Grant the plugin's capabilities to a WP_Role, skipping caps it already has.
 *
 * The `has_cap()` short-circuit is important because WP_Role::add_cap() always
 * writes to wp_options. Without it we would issue redundant writes when
 * iterating the cap list.
 *
 * @param WP_Role|null $role Role to add caps to. Null is a no-op.
 */
function wcpt_add_caps_to_role($role)
{
  if (!$role) {
    return;
  }
  foreach (wcpt_get_plugin_caps() as $cap) {
    if (!$role->has_cap($cap)) {
      $role->add_cap($cap);
    }
  }
}

/**
 * Grant the plugin's caps to all default roles - but only once per value of
 * WCPT_CAPS_VERSION on a given (sub)site.
 *
 * The stored `wcpt_caps_version` option is what makes this respectful of
 * site owners who customise capabilities with a role-management plugin
 * (User Role Editor, Members, PublishPress Capabilities, etc.). Once we have
 * granted at the current version, we never touch the roles again on
 * subsequent requests, so caps removed by an admin stay removed.
 *
 * Re-granting only happens when:
 *  - `WCPT_CAPS_VERSION` is bumped in a future plugin release (to deploy a
 *    new cap), or
 *  - the `wcpt_caps_version` option is explicitly cleared.
 */
function wcpt_maybe_grant_caps()
{
  $stored = (int) get_option('wcpt_caps_version', 0);
  if ($stored >= WCPT_CAPS_VERSION) {
    return;
  }
  wcpt_grant_caps_to_default_roles();
  update_option('wcpt_caps_version', WCPT_CAPS_VERSION, false);
}

/**
 * Grant the plugin's caps to all default roles, plus an activation-only
 * fallback for non-standard (multisite) subsites missing `administrator`.
 *
 * Security: the fallback is gated behind both `wcpt_is_in_activation_context()`
 * and `current_user_can('activate_plugins')` so it can never escalate
 * privileges if invoked from another context.
 */
function wcpt_grant_caps_to_default_roles()
{
  foreach (wcpt_get_default_capped_roles() as $role_name) {
    wcpt_add_caps_to_role(get_role($role_name));
  }

  if (get_role('administrator') || !wcpt_is_in_activation_context()) {
    return;
  }

  $user = wp_get_current_user();
  if (!$user || empty($user->roles) || !user_can($user, 'activate_plugins')) {
    return;
  }

  foreach ($user->roles as $role_name) {
    wcpt_add_caps_to_role(get_role($role_name));
  }
}

/**
 * True only while WordPress is processing our plugin's activation hook.
 */
function wcpt_is_in_activation_context()
{
  return doing_action('activate_' . plugin_basename(__FILE__));
}

/* flush rewrites upon activation */
register_activation_hook(__FILE__, 'wcpt_activate');
function wcpt_activate($network_wide = false)
{
  if (is_multisite() && $network_wide) {
    $site_ids = get_sites(array('fields' => 'ids', 'number' => 0));
    foreach ($site_ids as $site_id) {
      switch_to_blog($site_id);
      wcpt_activate_for_current_site();
      restore_current_blog();
    }
    return;
  }

  wcpt_activate_for_current_site();
}

/**
 * Per-(sub)site activation steps. Called once on single-site activation, or
 * once per existing subsite on network activation.
 */
function wcpt_activate_for_current_site()
{
  wcpt_register_post_type();
  wcpt_maybe_grant_caps();
  if (!get_option('wcpt_installed_at')) {
    add_option('wcpt_installed_at', time(), '', false);
  }
  flush_rewrite_rules();
}

/**
 * Catch the "WooCommerce installed *after* our plugin" case: WC creates the
 * `shop_manager` role on its own activation, so at our original grant time
 * the role didn't exist and we couldn't add caps to it. Add them now.
 *
 * This intentionally targets `shop_manager` only (the role that just became
 * available). It does not re-run the full grant, so site-owner customisations
 * to other roles are not disturbed.
 */
add_action('activated_plugin', 'wcpt_grant_caps_on_woocommerce_activation', 10, 1);
function wcpt_grant_caps_on_woocommerce_activation($plugin)
{
  if (strpos($plugin, '/woocommerce.php') === false) {
    return;
  }
  $roles = wcpt_get_default_capped_roles();
  if (!in_array('shop_manager', $roles, true)) {
    return;
  }
  wcpt_add_caps_to_role(get_role('shop_manager'));
}

/**
 * When a new multisite subsite is created (and our plugin is network-active),
 * grant our caps on that subsite on first creation.
 */
add_action('wp_initialize_site', 'wcpt_grant_caps_on_new_subsite', 20, 1);
function wcpt_grant_caps_on_new_subsite($site)
{
  if (!is_a($site, 'WP_Site')) {
    return;
  }
  switch_to_blog($site->blog_id);
  wcpt_maybe_grant_caps();
  restore_current_blog();
}

/* clean up caps and related options when the plugin is uninstalled */
register_uninstall_hook(__FILE__, 'wcpt_uninstall');

/**
 * Remove every cap this plugin has ever added, from every role, on every
 * (sub)site - then drop the version flag so a future re-install starts clean.
 *
 * We iterate all roles (not just our default set) so we also clean up caps
 * that a site owner may have added to a custom role via the
 * `wcpt_roles_with_caps` filter or via a role-management plugin.
 *
 * `wcpt_installed_at` is left in place: it's used by upgrade routines in
 * `update.php` to make decisions for users who reinstall. If a true clean
 * slate is needed, an admin can delete it manually.
 */
function wcpt_uninstall()
{
  if (is_multisite()) {
    $site_ids = get_sites(array('fields' => 'ids', 'number' => 0));
    foreach ($site_ids as $site_id) {
      switch_to_blog($site_id);
      wcpt_uninstall_for_current_site();
      restore_current_blog();
    }
    return;
  }

  wcpt_uninstall_for_current_site();
}

/**
 * Per-(sub)site uninstall steps. Removes the plugin's caps from every role
 * on the current site, and drops the `wcpt_caps_version` flag.
 */
function wcpt_uninstall_for_current_site()
{
  $caps = wcpt_get_plugin_caps();
  $roles = wp_roles();
  if ($roles && !empty($roles->roles)) {
    foreach (array_keys($roles->roles) as $role_name) {
      $role = get_role($role_name);
      if (!$role) {
        continue;
      }
      foreach ($caps as $cap) {
        if ($role->has_cap($cap)) {
          $role->remove_cap($cap);
        }
      }
    }
  }
  delete_option('wcpt_caps_version');
}

/* redirect to table editor */
add_action('plugins_loaded', 'wcpt_redirect_to_table_editor');
function wcpt_redirect_to_table_editor()
{
  global $pagenow;

  // edit
  if ($pagenow == 'post.php' && isset($_GET['post']) && isset($_GET['action']) && $_GET['action'] == 'edit') {
    $post_id = (int) $_GET['post'];
    $post = get_post_type($post_id);
    if ($post === 'wc_product_table') {
      wp_redirect(admin_url('/edit.php?post_type=wc_product_table&page=wcpt-edit&post_id=' . $post_id));
      exit;
    }
  }

  // add new
  if ($pagenow == 'post-new.php' && isset($_GET['post_type']) && $_GET['post_type'] == 'wc_product_table') {
    wp_redirect(admin_url('/edit.php?post_type=wc_product_table&page=wcpt-edit'));
    exit;
  }

}

/* plugin's table editor and global settings page */
define('WCPT_CAP', 'edit_wc_product_tables');
add_action('admin_menu', 'wcpt_hook_menu_pages');
function wcpt_hook_menu_pages()
{
  if (class_exists('WooCommerce')) { // check if WC is installed
    add_action('admin_enqueue_scripts', 'wcpt_enqueue_admin_scripts');
  }

  // editor page
  add_submenu_page('edit.php?post_type=wc_product_table', 'WC Product Table', 'Add New Table', WCPT_CAP, 'wcpt-edit', 'wcpt_editor_page');

  // global settings page
  add_submenu_page('edit.php?post_type=wc_product_table', 'WCPT Settings', 'Settings', WCPT_CAP, 'wcpt-settings', 'wcpt_settings_page');

  // addons page
  add_submenu_page('edit.php?post_type=wc_product_table', 'WCPT Addons', 'Addons', WCPT_CAP, 'wcpt-addons', 'wcpt_addons_page');

}

/* highlight the WC Product Table menu item when editing an existing wcpt table post */
add_action('admin_menu', 'wcpt_correct_menu_highlight');
function wcpt_correct_menu_highlight()
{
  if (
    isset($_GET['post_type']) &&
    $_GET['post_type'] === 'wc_product_table' &&
    isset($_GET['page']) &&
    $_GET['page'] === 'wcpt-edit' &&
    !empty($_GET['post_id'])
  ) {
    global $submenu_file;
    $submenu_file = "edit.php?post_type=wc_product_table";
  }
}

/**
 * Default table settings used for blank tables / first editor load.
 *
 * @param int $post_id Optional table post ID to stamp on the data.
 * @return array
 */
function wcpt_get_starter_table_data($post_id = 0)
{
  $table_data = array(
    'query' => array(
      'category' => array(),
      'orderby' => 'price',
      'order' => 'ASC',
      'limit' => 10,
      'paginate' => true,
      'visibility' => 'visible',
    ),
    'columns' => array(
      'laptop' => array(),
      'tablet' => array(),
      'phone' => array(),
    ),
    'navigation' => array(
      'laptop' => array(
        'header' => array(
          'rows' => array(
            array(
              'columns_enabled' => 'left-right',
              'columns' => array(
                'left' => array(
                  'template' => '',
                ),
                'right' => array(
                  'template' => '',
                ),
                'center' => array(
                  'template' => '',
                ),
              ),
            ),
          ),
        ),
        'left_sidebar' => false,
      ),
      'tablet' => false,
      'phone' => false,
    ),
    'navigation_settings' => array(
      'disableUrlUpdate' => true,
      'autoScroll' => array('laptop', 'tablet', 'phone'),
      'dynamicFilterTypes' => array('category', 'attribute', 'favorite', 'onSale', 'availability'),
      'paginationShowPrevNextIcons' => true,
      'paginationShowFirstLastIcons' => true,
      'paginationShowFirstLastNumbers' => true,
      'showProOptions' => true,
    ),
    'style' => array(
      'css' => '',
      'laptop' => array(),
      'tablet' => array(
        'inherit_laptop_style' => true,
      ),
      'phone' => array(
        'inherit_tablet_style' => false,
      ),
      'navigation' => array(),
    ),
    'elements' => array(
      'column' => array(),
      'navigation' => array(),
    ),
    'version' => WCPT_VERSION,
    'timestamp' => time(),
  );

  if ($post_id) {
    $table_data['id'] = (int) $post_id;
  }

  return $table_data;
}

/* create table editor page */
function wcpt_editor_page()
{
  if (!class_exists('WooCommerce'))
    return;

  if (empty($_GET['post_id']) && !empty($_GET['wcpt_preset'])) {
    $post_id = wp_insert_post(array('post_type' => 'wc_product_table'));
    $_GET['post_id'] = $post_id;
    wp_redirect(admin_url('edit.php?post_type=wc_product_table&page=wcpt-edit&wcpt_preset=' . $_GET['wcpt_preset'] . '&post_id=' . $post_id));
    exit;
  }

  if (!empty($_GET['post_id'])) {
    $post_id = (int) $_GET['post_id'];

    if (get_post_meta($post_id, 'wcpt_data', true)) {
      // previously saved table data
      $GLOBALS['wcpt_table_data'] = wcpt_get_table_data($post_id, 'edit');
    }

    if (empty($GLOBALS['wcpt_table_data']) || !is_array($GLOBALS['wcpt_table_data'])) {
      $table_data = wcpt_get_starter_table_data($post_id);

      // Persist once preset selection is done so blank tables can be viewed
      // without running migrations against missing settings keys.
      if (
        !function_exists('wcpt_preset__required') ||
        !wcpt_preset__required($post_id)
      ) {
        update_post_meta($post_id, 'wcpt_data', addslashes(json_encode($table_data)));
      }

      $GLOBALS['wcpt_table_data'] = apply_filters('wcpt_data', $table_data, 'edit');
    }

    ?>
    <script>
      var wcpt = {
        model: {},
        view: {},
        controller: {},
        data: <?php echo json_encode($GLOBALS['wcpt_table_data']); ?>,
      };
    </script>
    <?php
  }
  // editor template
  require(WCPT_PLUGIN_PATH . 'editor/editor.php');
}

/* esc data fields */
function wcpt_esc_attr(&$info)
{
  foreach ($info as $key => &$val) {
    if (is_string($val) && !in_array($key, array("heading", "css"))) {
      $val = esc_attr($val);
    } else if (is_array($val)) {
      wcpt_esc_attr($val);
    }
  }
}

// save table data over ajax
add_action('wp_ajax_wcpt_save_table_settings', 'wcpt_save_table_settings_over_ajax');
function wcpt_save_table_settings_over_ajax()
{

  // check for errors first
  $errors = array();

  // error: no table settings
  if (empty($_POST['wcpt_data'])) {
    $errors[] = 'Table settings were not received.';
  }

  // error: no post ID
  if (empty($_POST['wcpt_post_id'])) {
    $errors[] = 'Post ID was not received.';

    // error: unathorized user
  } else if (!current_user_can('edit_wc_product_table', (int) $_POST['wcpt_post_id'])) {
    $user = wp_get_current_user();
    $errors[] = 'User (' . implode(", ", $user->roles) . ') is not authorized to edit product tables.';
  }

  // error: no nonce
  if (empty($_POST['wcpt_nonce'])) {
    $errors[] = 'Nonce string was not received.';

    // error: wrong nonce
  } else if (!wp_verify_nonce($_POST['wcpt_nonce'], 'wcpt')) {
    $errors[] = 'Nonce verification failed.';

  }

  if (count($errors)) { // failure
    $error_message = 'WooCommerce Product Table error: Table data was not saved because:';
    foreach ($errors as $i => $error) {
      $error_message .= ' (' . ($i + 1) . ') ' . $error;
    }

    $remedy = ' Please contact plugin author at https://wcproducttable.com/support/ for prompt assistance with this issue!';

    echo wp_kses_post($error_message . $remedy);

  } else { // success
    $post_id = (int) $_POST['wcpt_post_id'];
    $table_data = json_decode(stripslashes($_POST['wcpt_data']), TRUE);
    if (!is_array($table_data)) {
      echo 'WooCommerce Product Table error: Table data was not saved because it could not be read.';
      wp_die();
    }
    $table_data = wcpt_strip_unsafe_element_types($table_data);
    $table_data['timestamp'] = time();
    update_post_meta($post_id, 'wcpt_data', addslashes(json_encode($table_data)));
    $my_post = array(
      'ID' => $post_id,
      'post_title' => (string) $_POST['wcpt_title'],
      'post_status' => 'publish',
    );
    wp_update_post($my_post);

    echo "success: Table data was saved.";
  }

  wp_die();
}

// save table data
function wcpt_save_table_settings($table_data)
{
  if (is_array($table_data)) {
    $post_id = $table_data['id'];
    $table_data = wcpt_strip_unsafe_element_types($table_data);
    $table_data['timestamp'] = time();
    update_post_meta($post_id, 'wcpt_data', addslashes(json_encode($table_data)));
  }
}

/* create plugin settings page */
function wcpt_settings_page()
{
  if (!class_exists('WooCommerce')) {
    return;
  }

  if (!empty($_GET['wcpt_reset_global_settings'])) {
    if (
      empty($_GET['_wp_nonce']) ||
      !wp_verify_nonce($_GET['_wp_nonce'], 'wcpt_reset_global_settings')
    ) {
      die();
    }

    do_action('wcpt_reset_global_settings');
    global $wpdb;
    // Delete 'wcpt_settings' option
    delete_option('wcpt_settings');
    // Delete all options like 'wcpt_settings%'
    $options = $wpdb->get_col(
      $wpdb->prepare(
        "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s",
        $wpdb->esc_like('wcpt_settings') . '%'
      )
    );
    foreach ($options as $option_name) {
      delete_option($option_name);
    }
    wp_safe_redirect(admin_url('edit.php?post_type=wc_product_table&page=wcpt-settings'));
  }

  $settings = wcpt_get_settings_data('edit');
  ?>
  <script>
    var wcpt = {
      model: {},
      view: {},
      controller: {},
      data: <?php echo json_encode($settings); ?>,
    };
  </script>
  <?php
  // settings page template
  require(WCPT_PLUGIN_PATH . 'editor/settings.php');
}

/**
 * Strip HTML from global-settings label fields that are plain text by design.
 */
function wcpt_sanitize_global_settings_plain_text_labels(&$settings)
{
  if (!is_array($settings)) {
    return;
  }

  $modal_label_keys = array('filters', 'sort', 'reset', 'apply');
  if (
    !empty($settings['modals']['labels']) &&
    is_array($settings['modals']['labels'])
  ) {
    foreach ($modal_label_keys as $label_key) {
      if (
        isset($settings['modals']['labels'][$label_key]) &&
        is_string($settings['modals']['labels'][$label_key])
      ) {
        $settings['modals']['labels'][$label_key] = wp_strip_all_tags(
          $settings['modals']['labels'][$label_key]
        );
      }
    }
  }

  if (
    !empty($settings['checkbox_trigger']['labels']['label']) &&
    is_string($settings['checkbox_trigger']['labels']['label'])
  ) {
    $settings['checkbox_trigger']['labels']['label'] = wp_strip_all_tags(
      $settings['checkbox_trigger']['labels']['label']
    );
  }

  if (
    !empty($settings['no_results']['label']) &&
    is_string($settings['no_results']['label'])
  ) {
    $settings['no_results']['label'] = wp_strip_all_tags($settings['no_results']['label']);
  }
}

/**
 * Sanitize a checkbox-trigger CSS style value for safe inline output.
 */
function wcpt_sanitize_checkbox_trigger_style_value($prop, $val)
{
  if ($val === '' || $val === null) {
    return '';
  }

  $val = trim((string) $val);

  switch ($prop) {
    case 'background-color':
    case 'border-color':
    case 'color':
      $hex = sanitize_hex_color($val);
      return $hex ? $hex : esc_attr($val);

    case 'border-width':
    case 'bottom':
      return absint($val) . 'px';

    case 'font-size':
      return preg_match('/^\d+(\.\d+)?(px|em|rem|%)?$/', $val) ? esc_attr($val) : '';

    default:
      return '';
  }
}

add_action('wp_ajax_wcpt_save_global_settings', 'wcpt_save_global_settings');
function wcpt_save_global_settings()
{
  if (
    empty($_POST['wcpt_data']) ||
    !wp_verify_nonce($_POST['wcpt_nonce'], 'wcpt') ||
    !current_user_can(WCPT_CAP)
  ) {
    wp_die();
  }

  $settings = json_decode(stripslashes($_POST['wcpt_data']), true);
  if (!is_array($settings)) {
    wp_die();
  }

  wcpt_sanitize_global_settings_plain_text_labels($settings);
  $settings['timestamp'] = time();
  $settings = addslashes(json_encode($settings));

  update_option('wcpt_settings', apply_filters('wcpt_global_settings', $settings), 'no');
  echo "WCPT success: Global settings saved.";
  wp_die();
}

/* create addons page */
function wcpt_addons_page()
{
  if (!class_exists('WooCommerce')) {
    return;
  }

  // settings page template
  require(WCPT_PLUGIN_PATH . 'addons/addons.php');
}

/* display error if minimum specifications to run WCPT are not met */
function wcpt_min_spec_warning()
{
  $errors = false;

  // check if php version is compatible
  if (version_compare(PHP_VERSION, '5.4.0') < 0) {
    $errors = true;
    ?>
    <div class="notice notice-error wcpt-needs-woocommerce">
      <p>
        <?php esc_html_e('WooCommerce Product Table requires at least PHP 5.4.0. Please request you webhost to update your PHP version or run the plugin on another server to avoid incompatibility issues and unexpected behaviour.', 'wc-product-table'); ?>
      </p>
    </div>
    <?php
  }

  // check if wordpress version is compatible
  if (
    version_compare($GLOBALS['wp_version'], '4.9.0') < 0
  ) {
    $errors = true;
    ?>
    <div class="notice notice-error wcpt-needs-woocommerce">
      <p>
        <?php esc_html_e('WooCommerce Product Table requires at least WordPress 4.9.0. Please update your WordPress version to avoid incompatibility issues and unexpected behaviour.', 'wc-product-table'); ?>
      </p>
    </div>
    <?php
  }

  // check if woocommerce is installed
  if (!class_exists('WooCommerce')) {
    $errors = true;
    ?>
    <div class="notice notice-error wcpt-needs-woocommerce">
      <p>
        <?php esc_html_e('WooCommerce Product Table needs the WooCommerce plugin to be installed and activated on your site!', 'wc-product-table'); ?>
        <a href="<?php echo esc_url(get_admin_url(false, "/plugin-install.php?s=woocommerce&tab=search&type=term")); ?>"
          target="_blank">
          <?php esc_html_e('Install now?', 'wc-product-table') ?>
        </a>
      </p>
    </div>
    <?php
  }

  // check if woocommerce version is compatible
  $wc_version_compat = true;
  if (class_exists('WooCommerce')) {
    $wc_info = get_plugin_data(WP_PLUGIN_DIR . '/woocommerce/woocommerce.php');
  }
  if (
    class_exists('WooCommerce') &&
    version_compare($wc_info['Version'], '3.4.4') < 0
  ) {
    $errors = true;
    $wc_version_compat = false;
    ?>
    <div class="notice notice-error wcpt-needs-woocommerce">
      <p>
        <?php esc_html_e('WooCommerce Product Table requires at least WooCommerce 3.4.4. Please update your WooCommerce version to avoid incompatibility issues and unexpected behaviour.', 'wc-product-table'); ?>
      </p>
    </div>
    <?php
  }

  // check if woocommerce products exist version is compatible
  if (
    class_exists('WooCommerce') &&
    $wc_version_compat &&
    !empty($_GET['post_type']) &&
    $_GET['post_type'] === 'wc_product_table'
  ) {
    $query = new WP_Query(
      array(
        'post_type' => 'product',
        'posts_per_page' => 1,
        'post_status' => 'publish',
      )
    );

    if (!(isset($query->found_posts) && $query->found_posts > 0)) {
      ?>
      <div class="notice notice-error wcpt-needs-woocommerce">
        <p>
          <?php esc_html_e("We couldn't find any published woocommerce products on your site! You cannot display any products in tables or lists if you do not have any published products on your site. See doc:", 'wc-product-table'); ?>
          <a href="https://docs.woocommerce.com/document/managing-products/" target="_blank">
            <?php esc_html_e('How to add woocommerce products', 'wc-product-table'); ?>
          </a>
        </p>
      </div>
      <?php
    }

  }

  ?>

  <?php
  if (!$errors)
    return;
  ?>
  <style media="screen">
    .wp-admin.post-type-wcpt #posts-filter,
    .wp-admin.post-type-wcpt .subsubsub,
    #menu-posts-wcpt .wp-submenu,
    #menu-posts-wcpt:after {
      display: none;
    }

    .wp-admin.post-type-wcpt .wcpt-needs-woocommerce {
      margin-top: 10px;
    }

    .wp-admin.post-type-wcpt .wcpt-needs-woocommerce p {
      font-size: 18px;
    }

    .plugin-card-woocommerce {
      border: 4px solid #03A9F4;
      animation: wcpt-pulse 1s infinite;
    }

    .plugin-card-woocommerce:hover {
      animation: none;
    }

    @-webkit-keyframes wcpt-pulse {
      0% {
        -webkit-box-shadow: 0 0 0 0 rgba(3, 169, 244, 1);
      }

      70% {
        -webkit-box-shadow: 0 0 0 15px rgba(3, 169, 244, 0);
      }

      100% {
        -webkit-box-shadow: 0 0 0 0 rgba(3, 169, 244, 0);
      }
    }

    @keyframes wcpt-pulse {
      0% {
        -moz-box-shadow: 0 0 0 0 rgba(3, 169, 244, 1);
        box-shadow: 0 0 0 0 rgba(3, 169, 244, 1);
      }

      70% {
        -moz-box-shadow: 0 0 0 15px rgba(3, 169, 244, 0);
        box-shadow: 0 0 0 15px rgba(3, 169, 244, 0);
      }

      100% {
        -moz-box-shadow: 0 0 0 0 rgba(3, 169, 244, 0);
        box-shadow: 0 0 0 0 rgba(3, 169, 244, 0);
      }
    }
  </style>
  <?php
}
add_action('admin_notices', 'wcpt_min_spec_warning');

/* back end scripts */
add_action('admin_enqueue_scripts', 'wcpt_enqueue_admin_scripts');
function wcpt_enqueue_admin_scripts()
{
  if (!isset($_GET['page']) || !in_array($_GET['page'], array('wcpt-edit', 'wcpt-settings')))
    return;

  // Google font: Ubuntu
  wp_enqueue_style('Ubuntu', 'https://fonts.googleapis.com/css?family=Ubuntu:300,400,500,600');

  // CSS
  // -- editor
  wp_enqueue_style('wcpt-editor', plugin_dir_url(__FILE__) . 'editor/assets/css/editor.css', null, WCPT_VERSION . '.' . filemtime(__DIR__ . '/editor/assets/css/editor.css'));

  // -- spectrum
  wp_enqueue_style('spectrum', plugin_dir_url(__FILE__) . 'editor/assets/css/spectrum.min.css', null, WCPT_VERSION);

  // -- block editor
  wp_enqueue_style('wcpt-block-editor', plugin_dir_url(__FILE__) . 'editor/partials/element-editor/block-editor/block-editor.css', null, WCPT_VERSION . '.' . filemtime(__DIR__ . '/editor/partials/element-editor/block-editor/block-editor.css'));

  // -- tabs
  wp_enqueue_style('wcpt-tabs', plugin_dir_url(__FILE__) . 'editor/partials/element-editor/tabs/tabs.css', null, WCPT_VERSION);

  // -- element editor
  wp_enqueue_style('wcpt-element-editor', plugin_dir_url(__FILE__) . 'editor/partials/element-editor/element-editor.css', null, WCPT_VERSION);

  // -- select2
  wp_enqueue_style('wcpt-select2', plugin_dir_url(__FILE__) . 'editor/assets/css/select2.css');

  // -- dominator - react apps
  wp_enqueue_style('wcpt-dominator-react-apps', plugin_dir_url(__FILE__) . 'editor/react/css.css');


  // JS
  // -- dominator
  wp_enqueue_script('wcpt-dominator', plugin_dir_url(__FILE__) . 'editor/assets/js/dominator_ui.js', array('jquery'), null, WCPT_VERSION);

  // -- dominator - react apps
  wp_enqueue_script('wcpt-dominator-react-apps', plugin_dir_url(__FILE__) . 'editor/react/js.js', array('jquery'), null, WCPT_VERSION);

  // -- util
  wp_enqueue_script('wp-util');

  // -- spectrum
  wp_enqueue_script('spectrum', plugin_dir_url(__FILE__) . 'editor/assets/js/spectrum.min.js', array('jquery'), null, false);

  // -- wp.media
  wp_enqueue_media();

  // -- block editor
  wp_enqueue_script('wcpt-block-editor', plugin_dir_url(__FILE__) . 'editor/partials/element-editor/block-editor/block-editor.js', array('jquery'), WCPT_VERSION, true);
  wp_enqueue_script('wcpt-block-editor-model', plugin_dir_url(__FILE__) . 'editor/partials/element-editor/block-editor/block-editor-model.js', array('jquery', 'wcpt-block-editor'), WCPT_VERSION, true);
  wp_enqueue_script('wcpt-block-editor-view', plugin_dir_url(__FILE__) . 'editor/partials/element-editor/block-editor/block-editor-view.js', array('jquery', 'wcpt-block-editor'), WCPT_VERSION . '.' . filemtime(__DIR__ . '/editor/partials/element-editor/block-editor/block-editor-view.js'), true);
  wp_enqueue_script('wcpt-block-editor-controller', plugin_dir_url(__FILE__) . 'editor/partials/element-editor/block-editor/block-editor-controller.js', array('jquery', 'wcpt-block-editor'), WCPT_VERSION, true);

  // -- tabs
  wp_enqueue_script('wcpt-tabs', plugin_dir_url(__FILE__) . 'editor/partials/element-editor/tabs/tabs.js', array('jquery'), WCPT_VERSION, true);

  // -- element editor
  wp_enqueue_script('wcpt-element-editor', plugin_dir_url(__FILE__) . 'editor/partials/element-editor/element-editor.js', array('jquery', 'wcpt-dominator'), WCPT_VERSION, true);

  // -- controller
  // TEMP: use file mtime as the version so edits bust the browser cache while debugging.
  $wcpt_controller_ver = @filemtime(plugin_dir_path(__FILE__) . 'editor/assets/js/controller.js') ?: WCPT_VERSION;
  wp_enqueue_script('wcpt-controller', plugin_dir_url(__FILE__) . 'editor/assets/js/controller.js', array('jquery', 'wcpt-dominator', 'wcpt-element-editor'), $wcpt_controller_ver, true);

  wp_localize_script(
    'wcpt-controller',
    'wcptEditor',
    array(
      'ajaxUrl' => admin_url('admin-ajax.php'),
      'dismissTableReadyNonce' => wp_create_nonce('wcpt_dismiss_table_ready_message'),
    )
  );

  // -- version
  wp_add_inline_script('wcpt-controller', 'var wcpt_version = "' . WCPT_VERSION . '";', 'after');
  wp_add_inline_script('wcpt-controller', 'var wcpt_is_pro = ' . (defined('WCPT_PRO') ? 'true' : 'false') . ';', 'after');

  // -- feedback anim
  wp_enqueue_script('wcpt-feedback-anim', plugin_dir_url(__FILE__) . 'editor/assets/js/feedback_anim.js', array('wcpt-controller'), WCPT_VERSION, true);

  // -- select2
  wp_enqueue_script('wcpt-select2', plugin_dir_url(__FILE__) . 'editor/assets/js/select2.min.js');
  wp_dequeue_script('gmwqp_select2_js'); // conflict fix

  // -- jquery ui
  wp_enqueue_script('jquery-ui-sortable');

}

add_action('admin_print_scripts', 'wcpt_admin_print_scripts');
function wcpt_admin_print_scripts()
{
  ?>
  <script>var wcpt_icons = "<?php echo esc_url(WCPT_PLUGIN_URL . 'assets/feather/'); ?>"; </script>
  <style media="screen">
    #menu-posts-wc_product_table .wp-submenu li:nth-child(3) {
      display: none;
    }
  </style>
  <?php
}

/**
 * Current frontend URL without query string (matches cart widget URL rules).
 */
function wcpt_get_current_url_without_query()
{
  $protocol = is_ssl() ? 'https://' : 'http://';
  $host = !empty($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : '';
  $uri = !empty($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/';
  $uri = strtok($uri, '?');

  return $protocol . $host . $uri;
}

/**
 * Whether the current request URL matches any of the given relative path patterns.
 * Pattern rules mirror the floating cart widget include/exclude URL matching.
 *
 * @param string $patterns_string Newline-separated relative URLs / patterns.
 * @return bool
 */
function wcpt_url_matches_path_patterns($patterns_string)
{
  if (empty($patterns_string) || !is_string($patterns_string)) {
    return false;
  }

  $patterns = preg_split('/\r\n|\r|\n/', trim($patterns_string));
  $patterns = array_filter(array_map('trim', $patterns));

  if (empty($patterns)) {
    return false;
  }

  $site_url = trailingslashit(site_url());
  $url = wcpt_get_current_url_without_query();

  foreach ($patterns as $path) {
    if (strpos($path, $site_url) === 0) {
      $path = substr($path, strlen($site_url));
    }

    $path = trim($path);

    if ($path === '/') {
      if ($url === $site_url || $url === untrailingslashit(site_url())) {
        return true;
      }
      continue;
    }

    if ($path === '/*') {
      return true;
    }

    // ensure no slash at start or end
    $path = preg_replace('/(^\s*\/)|(\/\s*$)/', '', $path);

    if (substr($path, -1) === '*') {
      $remove = 1;
      if (substr($path, -2) === '/*') {
        $remove = 2;
      }
      $prefix = substr($path, 0, strlen($path) - $remove);
      if (strpos($url, $site_url . $prefix . '/') !== false) {
        return true;
      }
    } else {
      $path .= '/';
      if ($url === $site_url . $path) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Whether plugin frontend scripts/styles should be skipped on the current page.
 *
 * Modes (manage_scripts):
 * - do_nothing: load on all pages
 * - include: only load on matching include_urls
 * - exclude: skip loading on matching exclude_urls
 *
 * @return bool True when assets should not load.
 */
function wcpt_should_skip_scripts()
{
  if (is_admin() && !wp_doing_ajax()) {
    return false;
  }

  $settings = wcpt_get_settings_data();
  $manage = !empty($settings['manage_scripts']) && is_array($settings['manage_scripts'])
    ? $settings['manage_scripts']
    : array();

  $mode = !empty($manage['mode']) ? $manage['mode'] : 'do_nothing';
  $should_skip = false;

  if ($mode === 'include') {
    $include_urls = !empty($manage['include_urls']) ? $manage['include_urls'] : '';
    // Skip everywhere except matching include URLs
    $should_skip = !wcpt_url_matches_path_patterns($include_urls);
  } else if ($mode === 'exclude') {
    $exclude_urls = !empty($manage['exclude_urls']) ? $manage['exclude_urls'] : '';
    $should_skip = wcpt_url_matches_path_patterns($exclude_urls);
  }

  return (bool) apply_filters('wcpt_should_skip_scripts', $should_skip, $mode, $manage);
}

/**
 * Script handles to dequeue when manage_scripts says to skip.
 *
 * @return array
 */
function wcpt_get_manage_script_handles()
{
  return apply_filters(
    'wcpt_manage_script_handles',
    array(
      'wcpt',
      'antiscroll',
      'freeze_table',
      'multirange',
      'wcpt-wc-price-calculator',
    )
  );
}

/**
 * Style handles to dequeue when manage_scripts says to skip.
 *
 * @return array
 */
function wcpt_get_manage_style_handles()
{
  return apply_filters(
    'wcpt_manage_style_handles',
    array(
      'wcpt',
      'antiscroll',
      'freeze_table',
      'multirange',
    )
  );
}

/**
 * Dequeue plugin assets when manage_scripts says to skip (covers late/addon enqueues too).
 */
add_action('wp_enqueue_scripts', 'wcpt_maybe_skip_scripts', 9999);
function wcpt_maybe_skip_scripts()
{
  if (!wcpt_should_skip_scripts()) {
    return;
  }

  foreach (wcpt_get_manage_script_handles() as $handle) {
    wp_dequeue_script($handle);
    wp_deregister_script($handle);
  }

  foreach (wcpt_get_manage_style_handles() as $handle) {
    wp_dequeue_style($handle);
    wp_deregister_style($handle);
  }
}

/**
 * Enqueue WooCommerce tipTip without breaking its DOMPurify dependency.
 *
 * Passing a $src to wp_enqueue_script() re-registers the handle. If that runs
 * before WooCommerce, the legacy `jquery-tiptip` handle is claimed without
 * `wc-dompurify`, and tipTip throws "DOMPurify is not defined" (e.g. in
 * Beaver Builder). Always enqueue WC's registered handle when available.
 */
function wcpt_enqueue_tiptip()
{
  if (wp_script_is('wc-jquery-tiptip', 'registered')) {
    wp_enqueue_script('wc-jquery-tiptip');
    return;
  }

  if (wp_script_is('jquery-tiptip', 'registered')) {
    wp_enqueue_script('jquery-tiptip');
    return;
  }

  if (!function_exists('WC')) {
    return;
  }

  $suffix = (defined('SCRIPT_DEBUG') && SCRIPT_DEBUG) ? '' : '.min';
  $version = defined('WC_VERSION') ? WC_VERSION : null;
  $url = WC()->plugin_url();

  if (!wp_script_is('wc-dompurify', 'registered')) {
    wp_register_script(
      'wc-dompurify',
      $url . '/assets/js/dompurify/purify' . $suffix . '.js',
      array(),
      $version,
      true
    );
  }

  wp_register_script(
    'wc-jquery-tiptip',
    $url . '/assets/js/jquery-tiptip/jquery.tipTip' . $suffix . '.js',
    array('jquery', 'wc-dompurify'),
    $version,
    true
  );

  wp_enqueue_script('wc-jquery-tiptip');
}

/* front end scripts */
add_action('wp_enqueue_scripts', 'wcpt_enqueue_scripts');
function wcpt_enqueue_scripts()
{

  if (
    defined('WCPT_DEV') &&
    WCPT_DEV
  ) {
    $min = '';
  } else {
    $min = '.min';
  }

  if (!class_exists('WooCommerce')) {
    return;
  }

  if (wcpt_should_skip_scripts()) {
    return;
  }

  // antiscroll
  wp_enqueue_script('antiscroll', plugin_dir_url(__FILE__) . 'assets/antiscroll/js.min.js', 'jquery', WCPT_VERSION, true);
  wp_enqueue_style('antiscroll', plugin_dir_url(__FILE__) . 'assets/antiscroll/css.min.css', false, WCPT_VERSION);

  // freeze table
  if (apply_filters('wcpt_use_legacy_freeze_table', false)) {
    $freeze_table_folder = 'freeze_table';
  } else {
    $freeze_table_folder = 'freeze_table_v2';
  }

  wp_enqueue_script('freeze_table', plugin_dir_url(__FILE__) . 'assets/' . $freeze_table_folder . '/js' . $min . '.js', array('jquery', 'antiscroll'), WCPT_VERSION, true);
  include(WCPT_PLUGIN_PATH . 'assets/' . $freeze_table_folder . '/tpl.html');
  wp_enqueue_style('freeze_table', plugin_dir_url(__FILE__) . 'assets/' . $freeze_table_folder . '/css' . $min . '.css', false, WCPT_VERSION);

  // photoswipe
  wp_enqueue_script(
    'wc-photoswipe',
    plugin_dir_url(WC_PLUGIN_FILE) . 'assets/js/photoswipe/photoswipe.min.js',
    false,
    WCPT_VERSION,
    true
  );

  wp_enqueue_script(
    'wc-photoswipe-ui-default',
    plugin_dir_url(WC_PLUGIN_FILE) . 'assets/js/photoswipe/photoswipe-ui-default.min.js',
    array('wc-photoswipe'),
    WCPT_VERSION,
    true
  );

  wp_enqueue_style(
    'wc-photoswipe',
    plugin_dir_url(WC_PLUGIN_FILE) . 'assets/css/photoswipe/photoswipe.min.css',
    false,
    WCPT_VERSION
  );

  wp_enqueue_style(
    'wc-photoswipe-default-skin',
    plugin_dir_url(WC_PLUGIN_FILE) . 'assets/css/photoswipe/default-skin/default-skin.min.css',
    false,
    WCPT_VERSION
  );

  add_action('wp_footer', 'wcpt_woocommerce_photoswipe');

  // multirange
  wp_enqueue_script('multirange', plugin_dir_url(__FILE__) . 'assets/multirange/js' . $min . '.js', 'jquery', WCPT_VERSION, true);
  wp_enqueue_style('multirange', plugin_dir_url(__FILE__) . 'assets/multirange/css' . $min . '.css', false, WCPT_VERSION);

  // WC measurement price calculator -- script
  if (
    class_exists('WC_Measurement_Price_Calculator') &&
    defined('WCPT_PRO')
  ) {
    // custom script
    wp_enqueue_script('wcpt-wc-price-calculator', WCPT_PLUGIN_URL . 'pro/assets/js/wc-measurement-price-calculator.js', array('jquery'), WC_VERSION, true);
    // tooltip required by MPC
    wcpt_enqueue_tiptip();
  }


  // WooCommerce Product Table - self
  // -- scripts
  $wcpt_script = 'assets/js' . $min . '.js';
  wp_enqueue_script('wcpt', plugin_dir_url(__FILE__) . $wcpt_script, array('jquery', 'freeze_table'), WCPT_VERSION . '.' . filemtime(__DIR__ . '/' . $wcpt_script), true);
  wp_localize_script(
    'wcpt',
    'wcpt_i18n',
    array(
      // 'ajax_url' => admin_url( 'admin-ajax.php' ),
      'i18n_no_matching_variations_text' => esc_attr__('Sorry, no products matched your selection. Please choose a different combination.', 'woocommerce'),
      'i18n_make_a_selection_text' => esc_attr__('Please select some product options before adding this product to your cart.', 'woocommerce'),
      'i18n_unavailable_variation_text' => esc_attr__('Sorry, this product is unavailable. Please choose a different combination.', 'woocommerce'),
      'i18n_out_of_stock_text' => esc_attr__('This product is currently out of stock and unavailable.', 'woocommerce'),
      'lang' => !empty($_REQUEST['lang']) ? $_REQUEST['lang'] : '',
      // 'currency_symbol' => get_woocommerce_currency_symbol()
    )
  );

  $settings = wcpt_get_settings_data();

  if (
    empty($settings['cart_widget']) ||
    empty($settings['cart_widget']['enabled_site_wide'])
  ) {
    $settings['cart_widget'] = array(
      'enabled_site_wide' => false,
      'exclude_urls' => false,
      'include_urls' => false,
      'link' => 'cart',
    );
  }

  $responsive_checkbox_trigger = false;
  if (
    !empty($settings['checkbox_trigger']) &&
    !empty($settings['checkbox_trigger']['r_toggle']) &&
    $settings['checkbox_trigger']['r_toggle'] === 'enabled'
  ) {
    $responsive_checkbox_trigger = true;
  }

  wp_localize_script(
    'wcpt',
    'wcpt_params',
    array(
      'ajax_url' => admin_url('admin-ajax.php'),
      'wc_ajax_url' => WC_AJAX::get_endpoint('%%endpoint%%'),
      'shop_url' => get_permalink(wc_get_page_id('shop')),
      'shop_table_id' => wcpt_get_shop_table_id(),
      'site_url' => site_url(),
      'cart_widget_enabled_site_wide' => $settings['cart_widget']['enabled_site_wide'],
      'cart_widget_exclude_urls' => !empty($settings['cart_widget']['exclude_urls']) ? $settings['cart_widget']['exclude_urls'] : false,
      'cart_widget_include_urls' => !empty($settings['cart_widget']['include_urls']) ? $settings['cart_widget']['include_urls'] : false,
      'initially_empty_cart' => !WC()->cart || !WC()->cart->get_cart_contents_count(),
      'breakpoints' => apply_filters(
        'wcpt_breakpoints',
        (
          !empty($GLOBALS['wcpt_breakpoints']) &&
          is_array($GLOBALS['wcpt_breakpoints'])
        )
        ? $GLOBALS['wcpt_breakpoints']
        : array('tablet' => '1199', 'phone' => '749')
      ),
      'price_decimals' => wc_get_price_decimals(),
      'price_decimal_separator' => wc_get_price_decimal_separator(),
      'price_thousand_separator' => wc_get_price_thousand_separator(),
      'price_format' => get_woocommerce_price_format(),
      'currency_symbol' => get_woocommerce_currency_symbol(),
      'initial_device' => wcpt_get_device(),
      'responsive_checkbox_trigger' => $responsive_checkbox_trigger,
      'pagination_slug' => wcpt_get_pagination_slug(),
      'permalink_structure' => get_option('permalink_structure'),
      'init_token' => wcpt_frontend_init_token(),
      'nav_modal_filter_layout' => wcpt_nav_modal_global_filter_layout(),
    )
  );

  wp_enqueue_script('wc-add-to-cart', apply_filters('woocommerce_get_asset_url', plugins_url('assets/js/frontend/add-to-cart' . $min . '.js', WC_PLUGIN_FILE), 'assets/js/frontend/add-to-cart' . $min . '.js'), array('jquery', 'wp-util'), WC_VERSION);
  wp_enqueue_script('wc-add-to-cart-variation', apply_filters('woocommerce_get_asset_url', plugins_url('assets/js/frontend/add-to-cart-variation' . $min . '.js', WC_PLUGIN_FILE), 'assets/js/frontend/add-to-cart-variation' . $min . '.js'), array('jquery', 'wp-util'), WC_VERSION);
  wp_enqueue_script('wp-mediaelement');
  include(WCPT_PLUGIN_PATH . 'templates/form-loading-screen.php');
  include(WCPT_PLUGIN_PATH . 'templates/checkbox-trigger.php');

  // -- styles
  wp_enqueue_style('wcpt', plugin_dir_url(__FILE__) . 'assets/css' . $min . '.css', false, WCPT_VERSION);
  wp_enqueue_style('wp-mediaelement');

  // media player button hover fix
  wp_add_inline_style('wcpt', '
    .mejs-button>button {
      background: transparent url(' . includes_url() . 'js/mediaelement/mejs-controls.svg) !important;
    }
    .mejs-mute>button {
      background-position: -60px 0 !important;
    }    
    .mejs-unmute>button {
      background-position: -40px 0 !important;
    }    
    .mejs-pause>button {
      background-position: -20px 0 !important;
    }    
  ');

  // Name your price
  if (function_exists('WC_Name_Your_Price')) {
    $wcpt_nyp_error_message_templates = apply_filters(
      'wc_nyp_error_message_templates',
      array(
        'invalid-product' => __('This is not a valid product.', 'wc_name_your_price'),
        'invalid' => __('&quot;%%TITLE%%&quot; could not be added to the cart. Please enter a valid, positive number.', 'wc_name_your_price'),
        'minimum' => __('&quot;%%TITLE%%&quot; could not be added to the cart. Please enter at least %%MINIMUM%%.', 'wc_name_your_price'),
        'hide_minimum' => __('&quot;%%TITLE%%&quot; could not be added to the cart. Please enter a higher amount.', 'wc_name_your_price'),
        'minimum_js' => __('Please enter at least %%MINIMUM%%.', 'wc_name_your_price'),
        'hide_minimum_js' => __('Please enter a higher amount.', 'wc_name_your_price'),
        'maximum' => __('&quot;%%TITLE%%&quot; could not be added to the cart. Please enter less than or equal to %%MAXIMUM%%.', 'wc_name_your_price'),
        'maximum_js' => __('Please enter less than or equal to %%MAXIMUM%%.', 'wc_name_your_price'),
        'empty' => __('Please enter an amount.', 'wc_name_your_price'),
        'minimum-cart' => __('&quot;%%TITLE%%&quot; cannot be purchased. Please enter at least %%MINIMUM%%.', 'wc_name_your_price'),
        'maximum-cart' => __('&quot;%%TITLE%%&quot; cannot be purchased. Please enter less than or equal to %%MAXIMUM%%.', 'wc_name_your_price'),
      )
    );

    wp_localize_script('wcpt', 'wcpt_nyp_error_message_templates', $wcpt_nyp_error_message_templates);
  }

  // WooCommerce Request a Quote (Addify)
  if (class_exists("Addify_Request_For_Quote")) {
    if (is_plugin_active('woocommerce-request-a-quote/class-addify-request-for-quote.php')) {
      $plugin_data = get_plugin_data(WP_PLUGIN_DIR . '/woocommerce-request-a-quote/class-addify-request-for-quote.php');
      $plugin_version = $plugin_data['Version'];

      // below v2.6.0
      if (version_compare($plugin_version, '2.6.0', '<')) {
        wp_enqueue_script('wcpt-addify-legacy', plugin_dir_url(__FILE__) . 'pro/assets/js/addify-request-quote-legacy' . $min . '.js', array('jquery', 'wcpt'), WCPT_VERSION, true);

      } else {
        // above v2.6.0
        wp_enqueue_script('wcpt-addify', plugin_dir_url(__FILE__) . 'pro/assets/js/addify-request-quote' . $min . '.js', array('jquery', 'wcpt'), WCPT_VERSION, true);

      }

    }
  }

  // JetPack lazy load image fix
  if (defined('JETPACK__VERSION')) {
    ob_start();
    ?>
    function wcpt_jetpack_lazy_load_compatibility(){
    document.querySelector( 'body' ).dispatchEvent(new Event( 'jetpack-lazy-images-load' ));
    }

    jQuery(function($){
    $('body').on('wcpt_after_every_load', '.wcpt', wcpt_jetpack_lazy_load_compatibility);
    })
    <?php
    wp_add_inline_script('wcpt', ob_get_clean(), 'after');
  }

  // WC measurement price calculator -- style
  if (
    class_exists('WC_Measurement_Price_Calculator') &&
    defined('WCPT_PRO')
  ) {
    wp_add_inline_style(
      'wcpt',
      '.wcpt #price_calculator {
        width: auto;
      }
      
      .wcpt #price_calculator input[type="text"],
      .wcpt #price_calculator input[type="number"],
      .wcpt #price_calculator input[type="text"],
      .wcpt #price_calculator input[type="number"] {
        width: 100px;
      }
      
      #tiptip_holder {
        display: none;
        position: absolute;
        top: 0;
        left: 0;
        z-index: 99999;
      }

      #tiptip_holder.tip_top {
        padding-bottom: 5px;
      }

      #tiptip_holder.tip_top #tiptip_arrow_inner {
        margin-top: -7px;
        margin-left: -6px;
        border-top-color: #464646;
      }

      #tiptip_holder.tip_bottom {
        padding-top: 5px;
      }

      #tiptip_holder.tip_bottom #tiptip_arrow_inner {
        margin-top: -5px;
        margin-left: -6px;
        border-bottom-color: #464646;
      }

      #tiptip_holder.tip_right {
        padding-left: 5px;
      }

      #tiptip_holder.tip_right #tiptip_arrow_inner {
        margin-top: -6px;
        margin-left: -5px;
        border-right-color: #464646;
      }

      #tiptip_holder.tip_left {
        padding-right: 5px;
      }

      #tiptip_holder.tip_left #tiptip_arrow_inner {
        margin-top: -6px;
        margin-left: -7px;
        border-left-color: #464646;
      }

      #tiptip_content, .chart-tooltip {
        font-size: 11px;
        color: #fff;
        padding: 0.5em 0.5em;
        background: #464646;
        -webkit-border-radius: 3px;
        -moz-border-radius: 3px;
        border-radius: 3px;
        -webkit-box-shadow: 1px 1px 3px rgba(0, 0, 0, 0.1);
        -moz-box-shadow: 1px 1px 3px rgba(0, 0, 0, 0.1);
        box-shadow: 1px 1px 3px rgba(0, 0, 0, 0.1);
        text-align: center;
        max-width: 150px;
      }

      #tiptip_content code, .chart-tooltip code {
        background: #888;
        padding: 1px;
      }

      #tiptip_arrow, #tiptip_arrow_inner {
        position: absolute;
        border-color: transparent;
        border-style: solid;
        border-width: 6px;
        height: 0;
        width: 0;
      }            
    '
    );
  }

  // NP Quote Request WooCommerce -- style
  if (class_exists('GPLS_WOO_RFQ')) {
    wp_add_inline_style(
      'wcpt',
      '.wcpt-cw-footer,
     .wcpt-cw-separator {
        display: none !important;
    }'
    );
  }

  // theme specific
  $theme_slug = trim(get_option('template'));

  if (substr($theme_slug, -6) == '-child') {
    $theme_slug = substr($theme_slug, 0, -6);
  }

  switch (strtolower($theme_slug)) {

    // -- be theme

    case 'betheme':

      wp_add_inline_style(
        'wcpt',
        '.wcpt-product-form, .wcpt {
          .mfn-variations-wrapper {
              display: none !important;
          }
          
          .mfn-variations-wrapper + table.variations {
              display: block !important;
          }
          
          a.quantity-change {
              display: none !important;
          }
      }'
      );

    //-- the7
    case 'dt-the7':
      wp_add_inline_style(
        'wcpt',
        ' .woocommerce-variation-add-to-cart .minus,
        .woocommerce-variation-add-to-cart .plus {
          padding: 0 !important;
          height: 40px !important;
          width: 25px !important;
          text-align: center !important;
        }'
      );

      break;

    //-- jupiterx
    case 'jupiterx':
      wp_add_inline_style(
        'wcpt',
        '.wcpt-quantity .input-group {
        display: none !important;
      }
      
      .wcpt-quantity input.qty {
        display: inline-block !important;
      }'
      );

      break;


    //-- jupiter
    case 'jupiter':
      wp_add_inline_style(
        'wcpt',
        '.wcpt-modal .cart select {
        height: 45px !important;
        font-size: 18px !important;
        line-height: 20px !important;
        font-weight: normal !important;
      }

      .wcpt-modal .cart input.qty {
        width: 80px !important;
        text-align: center !important;
        padding-right: 36px !important;
      }

      .woocommerce .wcpt-modal .cart .quantity {
        margin-left: 20px !important;
      }

      .wcpt-modal .cart .single_variation_wrap .single_variation {
        float: none !important;
      }

      .wcpt-product-form table.variations tr td {
        text-align: left
      }

      .wcpt-product-form table.variations tr td.label label {
        margin-top: 10px !important;
        display: inline-block !important;
      }'
      );

      break;

    //-- shopkeeper
    case 'shopkeeper':
      wp_add_inline_style(
        'wcpt',
        '.wcpt-modal .cart select {
        height: 45px !important;
        font-size: 18px !important;
        line-height: 20px !important;
        font-weight: normal !important;
      }

      .wcpt-product-form table.variations tr td.label label {
        margin-top: 10px !important;
        display: inline-block !important;
      }'
      );

      break;

    //-- flatsome
    case 'flatsome':
      wp_add_inline_style('wcpt', '
      .wcpt-product-form .woocommerce-variation-add-to-cart .plus,
      .wcpt-product-form .woocommerce-variation-add-to-cart .minus {
        display: none;
      }

      .wcpt-product-form .variations .reset_variations {
          position: relative !important;
          right: 0 !important;
          bottom: 0 !important;
          color: currentColor !important;
          opacity: 0.6;
          font-size: 11px;
          text-transform: uppercase;
      }

      .wcpt-product-form .cart .button,
      .wcpt .cart .button {
        margin-bottom: 0 !important;
      }

      .wcpt-quantity .qty {vertical-align: initial;}
      ');

      break;

    //-- x
    case 'x':
      wp_add_inline_style('wcpt', '
      .wcpt-product-form input.input-text[type="number"] {
        height: 44px !important;
      }
      ');

      break;

    //-- woodmart
    case 'woodmart':
      wp_add_inline_style('wcpt', '
      .wcpt-product-form .swatches-select {
        display: none !important;
      }

      .wcpt-product-form .quantity input[type="button"] {
        display: none !important;
      }

      .wcpt-product-form .woocommerce-variation-price .price {
        margin: 0 20px 0 0 !important;
      }

      .woodmart-products-shop-view {
        display: none !important;
      }

      div.quantity.wcpt-quantity-wrapper {
        font-size: 16px;    
      }

      ');

      break;

    //-- martfury
    case 'martfury':
      wp_add_inline_style('wcpt', '
      .wcpt-table {
        min-width: 100%;
      }
      ');

      break;

    //-- divi
    case 'divi':
      wp_add_inline_style('wcpt', '
      .wcpt-table {
        min-width: 100%;
      }

      .wcpt-add-to-cart-wrapper .quantity {
        width: auto !important;
      }

      .wcpt-add-to-cart-wrapper .quantity + button {
        vertical-align: middle !important;
      }

      .wcpt-product-form .woocommerce-variation-add-to-cart .button, .wcpt-product-form .button.button.single_add_to_cart_button,
      .wcpt-product-form .woocommerce-variation-add-to-cart .button:hover, .wcpt-product-form .button.button.single_add_to_cart_button:hover {
        padding: 12px 16px;
        height: auto !important;
        line-height: 1em !important; 
      }
      
      .wcpt-product-form .woocommerce-variation-add-to-cart .button:after, .wcpt-product-form .button.button.single_add_to_cart_button:after {
        display: none !important;
      } 
      
      html, body {
        overflow: visible !important;
      }

      ');

      break;

    //-- avada
    case 'avada':
      wp_add_inline_style('wcpt', '
      .wcpt-table {
        min-width: 100%;
      }

      body .wcpt-table input[type=number].qty {
        line-height: 17px !important;
        font-size: 14px !important;
        margin: 0 !important;
      }

      .wcpt-product-form .wcpt-quantity > input:not([type="number"]),
      .wcpt-table .wcpt-quantity > input:not([type="number"]) {
        display: none !important;
      }

      .wcpt-product-form .quantity .qty {
        width: 80px !important;
      }

      .wcpt-product-form .quantity input[type="button"] {
        display: none !important;
      }

      .wcpt-table .product-addon {
        width: 100% !important;
      }

      .wcpt-modal-content .woocommerce-variation.single_variation {
        display: none !important;
      }

      .avada-footer-scripts .pswp { 
        display: none; 
      }

      #products { 
        z-index: 2; 
        position: relative; 
      }
      
      ');

      break;

    // -- unicon
    case 'unicon':
      wp_add_inline_style('wcpt', '
      .wcpt .wcpt-table .wcpt-quantity > .input-group {
        display: inline-block !important;
        height: 100% !important;
        width: 100% !important;
    }

      .wcpt .wcpt-table .wcpt-quantity > .input-group > .input-group-btn {
        display: none !important;
      }

      .quantity .input-text {
        float: none !important;
        width: 100% !important;
        height: 100% !important;
        padding: 0 !important;
        background: transparent !important;
    }
      ');

      ob_start();
      ?>
      ;(function($){
      console.log("unicon");
      $('.wcpt').on('wcpt_layout', function(){
      $('.wcpt-quantity input').attr('type', 'number');
      })
      })(jQuery);

      <?php
      wp_add_inline_script('wcpt', ob_get_clean(), 'after');
      break;

    //-- equipo
    case 'equipo':
      wp_add_inline_style('wcpt', '
      .woocommerce-Tabs-panel .wcpt tr > th {
        width: auto !important;
        min-width: 0 !important;
      }
      ');

      break;


    //-- Total
    case 'total':
      wp_add_inline_style('wcpt', '
      .wcpt .quantity.wcpt-quantity > div.wpex-quantity-btns-wrap {
        display: inline-block !important;
        height: 100%;
      }
      
      .wcpt .quantity.wcpt-quantity > div.wpex-quantity-btns-wrap .wpex-quantity-btns {
          display: none !important;
      }
      ');

      break;

    //-- enfold
    case 'enfold':
      wp_add_inline_style('wcpt', '
      .wcpt-range-options-wrapper input[type=number] {
          width: 60px !important;
          height: 36px !important;
          margin-right: 5px !important;
          margin-bottom: 0 !important;
          display: inline-block !important;
          padding: 0 0 0 5px !important;
      }

      .wcpt div form.cart div.quantity {
        float: none !important;
        margin: 0 5px 5px 0;
        white-space: nowrap;
        border: none;
        vertical-align: middle;
        min-width: 0;
        width: auto;
      }

      #top .wcpt form.cart .single_add_to_cart_button {
        float: none !important;
        margin-bottom: 5px;
        padding: 12px 30px;
        vertical-align: middle;
      }

      .wcpt-product-form .single_add_to_cart_button {
        border: 1px solid #c7c7c7;
      }

      .wcpt .single_variation_wrap, 
      .wcpt-product-form .single_variation_wrap {
        margin: 0 0 20px !important;
      }

      .wcpt .reset_variations, 
      .wcpt-product-form .reset_variations {
        line-height: 1em;
        font-size: 12px;
        position: relative;
        right: 0;
        bottom: 0;
        height: auto;
        margin-top: 1em;
        display: inline-block;
      }

      ');

      ob_start();
      ?>
      jQuery(function($){
      setTimeout(function(){
      $('.wcpt-quantity > .qty').attr('type', 'number');
      }, 200);

      // Enfold - add the + - buttons
      function wcpt_avia_apply_quant_btn(){
      $( ".wcpt .cart .quantity input[type=number], .wcpt-product-form .cart .quantity input[type=number]" ).each( function()
      {
      var number = $(this),
      current_val = number.val(),
      cloned = number.clone( true );

      // WC 4.0 renders '' for grouped products
      if( ( 'undefined' == typeof( current_val ) ) || ( '' == ( current_val + '' ).trim() ) ) {
      var placeholder = cloned.attr( 'placeholder' );
      placeholder = ( ( 'undefined' == typeof( placeholder ) ) || ( '' == ( placeholder + '' ).trim() ) ) ? 1 : placeholder;
      cloned.attr( 'value', placeholder );
      }

      var max = parseFloat( number.attr( 'max' ) ),
      min = parseFloat( number.attr( 'min' ) ),
      step = parseInt( number.attr( 'step' ), 10 ),
      newNum = $( $( '
      <div />' ).append( cloned ).html().replace( 'number','text' ) ).insertAfter( number );
      number.remove();

      setTimeout(function(){
      if( newNum.next( '.plus' ).length === 0 ) {
      var minus = $( '<input type="button" value="-" class="minus">' ).insertBefore( newNum ),
      plus = $( '<input type="button" value="+" class="plus">' ).insertAfter( newNum );

      minus.on( 'click', function() {
      var the_val = parseInt( newNum.val(), 10 ) - step;
      the_val = the_val < 0 ? 0 : the_val; the_val=the_val < min ? min : the_val; newNum.val(the_val).trigger( "change" ); });
        plus.on( 'click' , function() { var the_val=parseInt( newNum.val(), 10 ) + step; the_val=the_val> max ? max : the_val;
        newNum.val(the_val).trigger( "change" );
        });
        }
        },10);

        });
        }

        $('body').on('wcpt_after_every_load', '.wcpt', wcpt_avia_apply_quant_btn);
        $('body').on('wcpt_product_form_ready', wcpt_avia_apply_quant_btn);
        })
        <?php
        wp_add_inline_script('wcpt', ob_get_clean(), 'after');

        break;

    //-- plumbin
    case 'plumbin':
      ob_start();
      ?>
        jQuery(function( $ ){
        function wcpt_plumbin_input_fix(){
        var $qty = $('.wcpt-quantity');
        $qty.each(function(){
        var $_this = $(this),
        $input = $_this.find('.qty'),
        $minus = $_this.find('.wcpt-minus'),
        $input_grp = $_this.find('.input-group');

        $input.attr('type', 'number');

        if( $input_grp.length ){
        $input.insertAfter($minus);
        $input_grp.remove();
        }
        })
        }

        wcpt_plumbin_input_fix();
        $('.wcpt').one('wcpt_layout', wcpt_plumbin_input_fix);
        setTimeout(wcpt_plumbin_input_fix, 1000);
        })
        <?php
        wp_add_inline_script('wcpt', ob_get_clean(), 'after');
        break;

    //-- bavarian
    case 'bavarian':
      ob_start();
      ?>
        jQuery(function($){
        $('body').on('click', 'a.wcpt-title, .wcpt-button-product_link, a.wcpt-product-image-wrapper, .wcpt-product-link',
        function(e){
        window.location = $(this).attr('href');
        setTimeout(function(){ $('.kt-preloader-obj').hide(); }, 1);
        })
        })
        <?php
        wp_add_inline_script('jquery', ob_get_clean(), 'after');

        break;


    //-- motor
    case 'motor':
      wp_add_inline_style('wcpt', '
      .wcpt + .row .stm-blog-pagination {
        display: none !important;
      }
      ');

      break;

    //-- riode
    case 'riode':
      ob_start();
      ?>
        jQuery(function($){
        var count = 10,
        clear = setInterval(function(){
        var $qty_plus = $('.wcpt-plus');
        $qty_plus.off('mousedown');
        --count;
        if( ! count ){
        clearInterval(clear);
        }
        }, 500);
        })
        <?php
        wp_add_inline_script('jquery', ob_get_clean(), 'after');

        break;

    default:
      // code...
      break;

  }

  // yith yraq
  if (
    defined('YITH_YWRAQ_PREMIUM') &&
    defined('WCPT_PRO')
  ) {
    wp_enqueue_script('wcpt-yith-ywraq', WCPT_PLUGIN_URL . 'pro/assets/js/yith-ywraq.js', array('jquery'), filemtime(WCPT_PLUGIN_PATH . 'pro/assets/js/yith-ywraq.js'), true);
    wp_add_inline_script('wcpt-yith-ywraq', 'var wcpt_ywraq_url="' . YITH_Request_Quote()->get_raq_page_url() . '"', 'after');

    $wcpt_ywraq_ids = array();
    $wcpt_ywraq_qtys = array();

    foreach (YITH_Request_Quote()->raq_content as $item) {
      $item_qty = isset($item['quantity']) ? $item['quantity'] : 1;

      if (!isset($item['variation_id'])) {
        $wcpt_ywraq_ids[] = $item['product_id'];
        $wcpt_ywraq_qtys[(string) $item['product_id']] = $item_qty;

      } else if ($item['variation_id'] != 0) {
        $wcpt_ywraq_ids[] = $item['variation_id'];
        $wcpt_ywraq_qtys[(string) $item['variation_id']] = $item_qty;
      }
    }

    wp_add_inline_script('wcpt-yith-ywraq', 'var wcpt_ywraq_ids=' . json_encode($wcpt_ywraq_ids) . '; ', 'after');
    wp_add_inline_script('wcpt-yith-ywraq', 'var wcpt_ywraq_qtys=' . json_encode((object) $wcpt_ywraq_qtys) . '; ', 'after');

    wp_enqueue_style('wcpt-yith-ywraq', WCPT_PLUGIN_URL . 'pro/assets/css/yith-ywraq.css', null, WC_VERSION);
  }

  // ultimate social media icons
  if (defined('SFSI_DOCROOT')) {
    wp_enqueue_script('wcpt-ultimate-social-media-icons', WCPT_PLUGIN_URL . 'pro/assets/js/ultimate-social-media-icons.js', array('jquery', 'SFSICustomJs'), WC_VERSION, true);
  }

  // product addons
  if (
    defined('WCPT_PRO') &&
    defined('WC_PRODUCT_ADDONS_VERSION')
  ) {
    // jquery tipTip (required for PAO image swatch tooltips on non-product pages)
    wcpt_enqueue_tiptip();

    // -- older versions
    if (version_compare(WC_PRODUCT_ADDONS_VERSION, '6.3.0', '<')) {
      wp_register_script('accounting', WC()->plugin_url() . '/assets/js/accounting/accounting.min.js', array('jquery'), '0.4.2');

      wp_dequeue_script('woocommerce-addons');
      wp_enqueue_script('woocommerce-addons', WCPT_PLUGIN_URL . 'pro/assets/js/addons.js', array('jquery', 'accounting'), WC_VERSION, true);

      $params = array(
        'price_display_suffix' => esc_attr(get_option('woocommerce_price_display_suffix')),
        'tax_enabled' => wc_tax_enabled(),
        'price_include_tax' => 'yes' === esc_attr(get_option('woocommerce_prices_include_tax')),
        'display_include_tax' => (wc_tax_enabled() && 'incl' === esc_attr(get_option('woocommerce_tax_display_shop'))) ? true : false,
        'ajax_url' => WC()->ajax_url(),
        'i18n_sub_total' => __('Subtotal', 'woocommerce-product-addons'),
        'i18n_remaining' => __('characters remaining', 'woocommerce-product-addons'),
        'currency_format_num_decimals' => absint(get_option('woocommerce_price_num_decimals')),
        'currency_format_symbol' => get_woocommerce_currency_symbol(),
        'currency_format_decimal_sep' => esc_attr(stripslashes(get_option('woocommerce_price_decimal_sep'))),
        'currency_format_thousand_sep' => esc_attr(stripslashes(get_option('woocommerce_price_thousand_sep'))),
        'trim_trailing_zeros' => apply_filters('woocommerce_price_trim_zeros', false),
        'is_bookings' => class_exists('WC_Bookings'),
        'trim_user_input_characters' => apply_filters('woocommerce_product_addons_show_num_chars', 1000),
        'quantity_symbol' => 'x ',
      );

      if (!function_exists('get_woocommerce_price_format')) {
        $currency_pos = get_option('woocommerce_currency_pos');

        switch ($currency_pos) {
          case 'left':
            $format = '%1$s%2$s';
            break;
          case 'right':
            $format = '%2$s%1$s';
            break;
          case 'left_space':
            $format = '%1$s&nbsp;%2$s';
            break;
          case 'right_space':
            $format = '%2$s&nbsp;%1$s';
            break;
        }

        $params['currency_format'] = esc_attr(str_replace(array('%1$s', '%2$s'), array('%s', '%v'), $format));
      } else {
        $params['currency_format'] = esc_attr(str_replace(array('%1$s', '%2$s'), array('%s', '%v'), get_woocommerce_price_format()));
      }

      wp_localize_script('woocommerce-addons', 'woocommerce_addons_params', apply_filters('woocommerce_product_addons_params', $params));

      wp_enqueue_style('woocommerce-addons-css', plugins_url() . '/woocommerce-product-addons/assets/css/frontend.css');

      // -- newer versions
    } else {

      // style
      if (!wp_script_is('woocommerce-addons-css', 'enqueued')) {
        wp_enqueue_style('woocommerce-addons-css', plugins_url() . '/woocommerce-product-addons/assets/css/frontend/frontend.css');
      }

    }
  }

  // WowAddons (Product Addons by WPXPO)
  // Load frontend (+ wowdate) on table pages so date/time pickers bind on
  // DOMContentLoaded. AJAX-injected copies alone miss that event and never init.
  if (defined('PRAD_VER')) {
    do_action('prad_enqueue_block_css');
    do_action('prad_enqueue_block_js');
  }

}

/**
 * Get the pagination key used by WordPress.
 *
 * Retrieves the pagination base slug (e.g., 'page') if pretty permalinks are enabled,
 * or the query variable key (e.g., 'paged') if plain permalinks are used.
 *
 * @global WP_Rewrite $wp_rewrite WordPress rewrite component.
 * @return string The pagination key ('paged' for plain permalinks, pagination base slug for pretty permalinks).
 */
function wcpt_get_pagination_slug()
{
  global $wp_rewrite;

  // Ensure $wp_rewrite is available and check if permalinks are enabled
  if (isset($wp_rewrite) && is_object($wp_rewrite) && $wp_rewrite->using_permalinks()) {
    // Pretty permalinks are enabled, use the pagination base slug
    $pagination_base = $wp_rewrite->pagination_base;

    // If the pagination base is somehow empty with permalinks enabled, default to 'page'.
    if (empty($pagination_base)) {
      $pagination_base = 'page';
    }
    return $pagination_base;

  } else {
    // Plain permalinks are used (e.g., ?paged=2), the key is 'paged'.
    return 'paged';
  }
}

/**
 * Get the current archive page number from a query.
 *
 * Post type archives use the `paged` query var. Paginated static pages — including
 * the WooCommerce shop page — use `page` instead. This helper checks both.
 *
 * @param WP_Query|null $query Optional query object. Defaults to the main query.
 * @return int Current page number (minimum 1).
 */
function wcpt_get_archive_paged_from_url()
{
  if (empty($_SERVER['REQUEST_URI'])) {
    return 1;
  }

  $pagination_slug = wcpt_get_pagination_slug();
  $uri = wp_unslash($_SERVER['REQUEST_URI']);

  if (preg_match('#/' . preg_quote($pagination_slug, '#') . '/(\d+)/?#', $uri, $matches)) {
    return max(1, (int) $matches[1]);
  }

  if ('paged' === $pagination_slug && !empty($_GET['paged'])) {
    return max(1, (int) $_GET['paged']);
  }

  return 1;
}

function wcpt_get_archive_paged($query = null)
{
  if (!$query) {
    global $wp_query;
    $query = $wp_query;
  }

  if (!($query instanceof WP_Query)) {
    return wcpt_get_archive_paged_from_url();
  }

  $paged = max(0, (int) $query->get('paged', 0));
  $page = max(0, (int) $query->get('page', 0));

  if (!empty($query->query)) {
    if (!empty($query->query['paged'])) {
      $paged = max($paged, (int) $query->query['paged']);
    }
    if (!empty($query->query['page'])) {
      $page = max($page, (int) $query->query['page']);
    }
  }

  // Paginated WP Pages (incl. WC shop) use `page`; post archives use `paged`.
  // On Page queries `paged` often defaults to 1, so take the higher value.
  $resolved = max($paged, $page);

  if ($resolved <= 1) {
    $resolved = wcpt_get_archive_paged_from_url();
  }

  return max(1, $resolved);
}

function wcpt_woocommerce_photoswipe()
{
  wc_get_template('single-product/photoswipe.php');
}

/* permitted shortcode attributes */
add_action('init', 'wcpt_set_permitted_shortcode_attributes');
function wcpt_set_permitted_shortcode_attributes()
{
  $GLOBALS['wcpt_permitted_shortcode_attributes'] = apply_filters(
    'wcpt_permitted_shortcode_attributes',
    array(
      'id',
      'name',
      'offset',
      'limit',
      'category',
      'orderby',
      'order',
      'ids',
      'exclude_ids',
      'skus',
      'exclude_skus',
      'exclude_category',
      'use_default_search',
      'class',

      'auto_scroll',
      'laptop_auto_scroll',
      'tablet_auto_scroll',
      'phone_auto_scroll',

      'laptop_scroll_offset',
      'tablet_scroll_offset',
      'phone_scroll_offset',

      'url_update',
      'update_url',
      'disable_url_update',
      'disable_ajax',
      'pagination_show_prev_next_icons',
      'pagination_show_first_last_icons',
      'pagination_show_first_last_numbers',

      'html_class',
    )
  );
}

/* exclude products by category (and tags if provided) */
add_filter('wcpt_query_args', 'wcpt_query_args__sc_attrs__exclude_category_and_tags', 20, 1);
function wcpt_query_args__sc_attrs__exclude_category_and_tags($query_args = array())
{
  $table_data = wcpt_get_table_data();
  $sc_attrs = $table_data['query']['sc_attrs'];

  $rules = array(
    "product_cat" => !empty($sc_attrs['exclude_category']) ? $sc_attrs['exclude_category'] : "",
    "product_tag" => !empty($sc_attrs['exclude_tags']) ? $sc_attrs['exclude_tags'] : ""
  );

  foreach ($rules as $taxonomy => $rule_string) {
    if (!empty($rule_string)) {

      $term_slugs = array_map('trim', explode(',', $rule_string));

      if (empty($query_args['tax_query'])) {
        $query_args['tax_query'] = array();
      }
      $query_args['tax_query'][] = array(
        'taxonomy' => $taxonomy,
        'field' => 'slug',
        'terms' => $term_slugs,
        'operator' => 'NOT IN'
      );

    }

  }

  return $query_args;
}

/* exclude products by ID */
add_filter('wcpt_query_args', 'wcpt_query_args__sc_attrs__exclude_ids', 20, 1);
function wcpt_query_args__sc_attrs__exclude_ids($query_args = array())
{
  $table_data = wcpt_get_table_data();
  $sc_attrs = $table_data['query']['sc_attrs'];

  if (
    !empty($sc_attrs['exclude_ids']) &&
    trim($sc_attrs['exclude_ids'])
  ) {
    $exclude_ids = array_map('intval', array_map('trim', explode(',', $sc_attrs['exclude_ids'])));

    if (empty($query_args['post__not_in'])) {
      $query_args['post__not_in'] = array();
    }

    $query_args['post__not_in'] = array_merge($query_args['post__not_in'], $exclude_ids);
  }

  return $query_args;
}

/* exclude products by SKU */
add_filter('wcpt_query_args', 'wcpt_query_args__sc_attrs__exclude_skus', 20, 1);
function wcpt_query_args__sc_attrs__exclude_skus($query_args = array())
{
  global $wpdb;
  $table_data = wcpt_get_table_data();
  $sc_attrs = $table_data['query']['sc_attrs'];

  if (
    !empty($sc_attrs['exclude_skus']) &&
    trim($sc_attrs['exclude_skus'])
  ) {
    $exclude_skus = array_map('trim', explode(',', $sc_attrs['exclude_skus']));

    $placeholders = implode(', ', array_fill(0, count($exclude_skus), '%s'));
    $sql = "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key='_sku' AND meta_value IN ($placeholders)";
    $query = $wpdb->prepare($sql, $exclude_skus);
    $exclude_product_ids = $wpdb->get_col($query);

    if (empty($query_args['post__not_in'])) {
      $query_args['post__not_in'] = array();
    }

    $query_args['post__not_in'] = array_merge($query_args['post__not_in'], $exclude_product_ids);
  }

  return $query_args;
}

/* resolve post__in and post__not_in */
add_filter('wcpt_query_args', 'wcpt_query_args__sc_attrs__resolve_include_exclude_ids', 21, 1);
function wcpt_query_args__sc_attrs__resolve_include_exclude_ids($query_args = array())
{
  if (
    !empty($query_args['post__not_in']) &&
    !empty($query_args['post__in']) &&
    is_array($query_args['post__not_in']) &&
    is_array($query_args['post__in'])
  ) {
    $query_args['post__in'] = array_diff($query_args['post__in'], $query_args['post__not_in']);

    foreach ($query_args['post__not_in'] as $_id) {
      $index = array_search($_id, $query_args['post__in']);
      if (false !== $index) {
        unset($query_args['post__in'][$index]);
      }
    }

    unset($query_args['post__not_in']);
  }

  return $query_args;
}

/* wcpt ajax shortcode */
add_action('wc_ajax_wcpt_ajax', 'wcpt_ajax');
add_action('wp_ajax_wcpt_ajax', 'wcpt_ajax');
add_action('wp_ajax_nopriv_wcpt_ajax', 'wcpt_ajax');
function wcpt_ajax()
{
  if (!empty($_REQUEST['id'])) {
    $sc_attrs = '';
    if (
      !empty($_REQUEST[$_REQUEST['id'] . '_sc_attrs']) &&
      $_REQUEST[$_REQUEST['id'] . '_sc_attrs'] = json_decode(stripslashes($_REQUEST[$_REQUEST['id'] . '_sc_attrs']))
    ) {
      $numeric_sc_attrs = array(
        'laptop_scroll_offset',
        'tablet_scroll_offset',
        'phone_scroll_offset',
        'offset',
        'limit',
      );
      foreach ($_REQUEST[$_REQUEST['id'] . '_sc_attrs'] as $key => $val) {
        if (in_array($key, $GLOBALS['wcpt_permitted_shortcode_attributes'])) {
          if (in_array($key, $numeric_sc_attrs, true)) {
            $val = (int) $val;
          }
          $sc_attrs .= ' ' . $key . '="' . $val . '" ';
        }
      }
    }

    $id = (int) $_REQUEST['id'];
    if (is_numeric($id)) {
      // remove square brackets and < brackets to prevent shortcode or js execution
      $sc_attrs = preg_replace('/[\[\]<>]/', '', $sc_attrs);
      echo do_shortcode('[product_table id="' . $id . '" ' . $sc_attrs . ' ]');
    }

  }
  die();
}

function wcpt_is_pagination_only_request()
{
  return (
    wp_doing_ajax() &&
    !empty($_REQUEST['wcpt_paginate_only']) &&
    in_array(strtolower((string) $_REQUEST['wcpt_paginate_only']), array('1', 'true', 'yes'), true)
  );
}

/**
 * Table paging params on the original request, e.g. 12267_paged.
 * Reads the raw query string so later $_GET changes do not count.
 *
 * @return string[]
 */
function wcpt_request_table_paging_keys()
{
  $query = isset($_SERVER['QUERY_STRING']) ? $_SERVER['QUERY_STRING'] : '';
  $params = array();
  parse_str($query, $params);

  $keys = array();
  foreach ($params as $key => $val) {
    if (preg_match('/^\d+_paged$/', (string) $key)) {
      $keys[] = (string) $key;
    }
  }

  return $keys;
}

/**
 * A stacked ?111_paged=2&222_paged=3 address is not a real page. Send it
 * back to the first table's page so crawlers stop multiplying combinations.
 */
add_action('template_redirect', 'wcpt_redirect_stacked_table_pagination', 0);
function wcpt_redirect_stacked_table_pagination()
{
  if (is_admin() || wp_doing_ajax()) {
    return;
  }

  $keys = wcpt_request_table_paging_keys();
  if (count($keys) < 2) {
    return;
  }

  wp_safe_redirect(remove_query_arg(array_slice($keys, 1)), 301);
  exit;
}

/**
 * Paginated table URLs are slices of the same page. Keep them out of the index.
 */
add_filter('wp_robots', 'wcpt_robots_for_table_pagination');
function wcpt_robots_for_table_pagination($robots)
{
  if (!wcpt_request_has_table_page()) {
    return $robots;
  }

  $robots['noindex'] = true;
  $robots['follow'] = true;
  unset($robots['index']);

  return $robots;
}

add_action('send_headers', 'wcpt_table_pagination_robots_header');
function wcpt_table_pagination_robots_header()
{
  if (is_admin() || !wcpt_request_has_table_page()) {
    return;
  }

  header('X-Robots-Tag: noindex, follow', false);
}

add_action('wp_head', 'wcpt_table_pagination_robots_meta', 1);
function wcpt_table_pagination_robots_meta()
{
  if (!wcpt_request_has_table_page()) {
    return;
  }

  echo "<meta name=\"robots\" content=\"noindex, follow\" />\n";
}

function wcpt_request_has_table_page()
{
  $query = isset($_SERVER['QUERY_STRING']) ? $_SERVER['QUERY_STRING'] : '';
  $params = array();
  parse_str($query, $params);

  foreach ($params as $key => $val) {
    if (preg_match('/^\d+_paged$/', (string) $key) && (int) $val > 1) {
      return true;
    }
  }

  return false;
}

/**
 * Ajax pagination is generated from the Ajax request, so the link inherits
 * admin-ajax / wc-ajax and the shortcode payload. Visitors only need a normal
 * page URL; the click handler reads the page number and keeps the table state.
 *
 * @param string $link Pagination URL from paginate_links().
 * @return bool
 */
function wcpt_pagination_link_is_ajax_payload($link)
{
  return strpos($link, 'admin-ajax.php') !== false
    || strpos($link, 'wc-ajax=') !== false
    || strpos($link, '_sc_attrs=') !== false
    || strpos($link, 'wcpt_paginate_only=') !== false;
}

/**
 * Front-end page the visitor is actually on, without its query string.
 *
 * @return string
 */
function wcpt_pagination_public_base()
{
  $candidates = array();

  if (wp_doing_ajax()) {
    $referer = wp_get_referer();
    if ($referer) {
      $candidates[] = $referer;
    }
  }

  if (!empty($_SERVER['HTTP_HOST']) && !empty($_SERVER['REQUEST_URI'])) {
    $scheme = is_ssl() ? 'https' : 'http';
    $candidates[] = $scheme . '://' . wp_unslash($_SERVER['HTTP_HOST']) . wp_unslash($_SERVER['REQUEST_URI']);
  }

  $candidates[] = home_url('/');
  $site_host = strtolower((string) wp_parse_url(home_url(), PHP_URL_HOST));

  foreach ($candidates as $candidate) {
    $host = strtolower((string) wp_parse_url($candidate, PHP_URL_HOST));
    $path = (string) wp_parse_url($candidate, PHP_URL_PATH);
    $query = (string) wp_parse_url($candidate, PHP_URL_QUERY);

    if (!$host || $host !== $site_host) {
      continue;
    }
    if (strpos($path, 'admin-ajax.php') !== false || strpos($query, 'wc-ajax=') !== false) {
      continue;
    }

    $slug = wcpt_get_pagination_slug();
    if ($slug && $slug !== 'paged') {
      $path = preg_replace('#/' . preg_quote($slug, '#') . '/\d+/?$#', '/', $path);
    }
    if ($path === '') {
      $path = '/';
    }

    $origin = wp_parse_url($candidate, PHP_URL_SCHEME) . '://' . wp_parse_url($candidate, PHP_URL_HOST);
    $port = wp_parse_url($candidate, PHP_URL_PORT);
    if ($port) {
      $origin .= ':' . $port;
    }

    return $origin . $path;
  }

  return home_url('/');
}

/**
 * Replace an Ajax pagination URL with the public page and its page number.
 *
 * @param string $link     Link produced for the Ajax request.
 * @param string $table_id Current table id.
 * @return string
 */
function wcpt_pagination_public_link($link, $table_id)
{
  $sc_attrs = array();
  if (
    !empty($GLOBALS['wcpt_table_data']['query']['sc_attrs']) &&
    is_array($GLOBALS['wcpt_table_data']['query']['sc_attrs'])
  ) {
    $sc_attrs = $GLOBALS['wcpt_table_data']['query']['sc_attrs'];
  }

  $parts = wp_parse_url($link);
  $query = array();
  if (!empty($parts['query'])) {
    parse_str($parts['query'], $query);
  }

  $own_key = $table_id . '_paged';
  $page = 1;
  if (!empty($query[$own_key]) && (int) $query[$own_key] > 1) {
    $page = (int) $query[$own_key];
  } elseif (!empty($sc_attrs['_archive']) && !empty($query['paged']) && (int) $query['paged'] > 1) {
    $page = (int) $query['paged'];
  } else {
    $slug = wcpt_get_pagination_slug();
    if ($slug && $slug !== 'paged' && !empty($parts['path']) && preg_match('#/' . preg_quote($slug, '#') . '/(\d+)/?$#', $parts['path'], $matches)) {
      $page = (int) $matches[1];
    }
  }

  $base = wcpt_pagination_public_base();
  $is_archive = !empty($sc_attrs['_archive']);
  $slug = wcpt_get_pagination_slug();

  if ($is_archive && $slug && $slug !== 'paged') {
    $path = (string) wp_parse_url($base, PHP_URL_PATH);
    if ($path === '') {
      $path = '/';
    }
    $origin = preg_replace('#^([^/]+//[^/]+).*$#', '$1', $base);
    if ($page > 1) {
      return $origin . user_trailingslashit(untrailingslashit($path) . '/' . $slug . '/' . $page);
    }
    return $origin . user_trailingslashit($path);
  }

  if ($is_archive) {
    if ($page > 1) {
      return add_query_arg('paged', $page, $base);
    }
    return remove_query_arg('paged', $base);
  }

  if ($page > 1) {
    return add_query_arg($own_key, $page, $base);
  }

  return remove_query_arg($own_key, $base);
}

// removes other woocommerce arguments and other tables' paging params from pagination links
add_filter('paginate_links', 'wcpt_paginate_links');
function wcpt_paginate_links($link)
{
  $table_id = !empty($GLOBALS['wcpt_table_data']['id']) ? (string) $GLOBALS['wcpt_table_data']['id'] : '';

  if ($table_id !== '' && wcpt_pagination_link_is_ajax_payload($link)) {
    $link = wcpt_pagination_public_link($link, $table_id);
  }

  $remove = array('add-to-cart', 'variation_id', 'product_id', 'quantity');
  foreach ($_GET as $key => $val) {
    if (substr($key, 0, 10) === 'attribute_') {
      $remove[] = $key;
    }
  }

  $own_key = $table_id !== '' ? $table_id . '_paged' : '';
  $parts = wp_parse_url($link);
  if (!empty($parts['query'])) {
    $query = array();
    parse_str($parts['query'], $query);
    foreach ($query as $key => $val) {
      if (preg_match('/^\d+_paged$/', (string) $key) && (string) $key !== $own_key) {
        $remove[] = $key;
      }
      if (substr((string) $key, -9) === '_sc_attrs' || $key === 'wcpt_paginate_only' || $key === 'wc-ajax') {
        $remove[] = $key;
      }
    }
  }

  return remove_query_arg($remove, $link);
}

// remove inline editor buttons from 'ALL Tables' page
// add_filter('post_row_actions', 'wcpt_row_buttons', 10, 2);
// function wcpt_row_buttons($actions, $post)
// {
//   if ($post->post_type == 'wc_product_table') {
//     unset($actions['inline hide-if-no-js'], $actions['view']);
//   }
//   return $actions;
// }

// add view product table link in admin bar
add_action('admin_bar_menu', 'wcpt_add_view_button_to_wcpt_editor', 100);
function wcpt_add_view_button_to_wcpt_editor($admin_bar)
{
  // Only run on product table edit pages
  if (
    !is_admin() ||
    !isset($_GET['page']) ||
    $_GET['page'] !== 'wcpt-edit' ||
    !isset($_GET['post_id'])
  ) {
    return;
  }

  $post_id = (int) $_GET['post_id'];
  $post_status = get_post_status($post_id);

  // Only show for published tables
  if ($post_status !== 'publish') {
    return;
  }

  // Add the view button to admin bar
  $admin_bar->add_node([
    'id' => 'view',
    'title' => __('View Table'),
    'href' => get_permalink($post_id),
    'meta' => [
      'target' => '_blank',
      'class' => 'ab-item'
    ]
  ]);
}

require_once(WCPT_PLUGIN_PATH . 'preview-form/preview-form.php');

// cancel add to cart redirect when WCPT is adding to cart 
if (
  !empty($_REQUEST['wcpt_payload']) ||
  !empty($_REQUEST['wcpt_request'])
) {
  // needs to be disabled because the cart redirect breaks table add to cart functinality
  function wcpt_disable_cart_redirect($value)
  {
    return "no";
  }
  add_filter('option_woocommerce_cart_redirect_after_add', 'wcpt_disable_cart_redirect', 10, 1);
}

/**
 * Quantity written by the overwrite branch.
 *
 * The request value is not trusted. 0 removes the line. false leaves the
 * line as it is (below the minimum, above the maximum, or rejected by
 * woocommerce_update_cart_validation).
 *
 * @param mixed  $raw_qty       Request quantity.
 * @param string $cart_item_key Cart item key.
 * @param array  $cart_item     Cart line.
 * @return int|float|false
 */
function wcpt_overwrite_cart_quantity($raw_qty, $cart_item_key, $cart_item)
{
  if (is_array($raw_qty) || is_object($raw_qty)) {
    return false;
  }

  $quantity = wc_stock_amount(wp_unslash($raw_qty));

  if ($quantity <= 0) {
    return 0;
  }

  $product = (isset($cart_item['data']) && is_a($cart_item['data'], 'WC_Product')) ? $cart_item['data'] : null;
  if (!$product) {
    $lookup_id = !empty($cart_item['variation_id']) ? $cart_item['variation_id'] : (isset($cart_item['product_id']) ? $cart_item['product_id'] : 0);
    $product = $lookup_id ? wc_get_product($lookup_id) : null;
  }

  if ($product) {
    if ($quantity < $product->get_min_purchase_quantity()) {
      return false;
    }

    $max = $product->get_max_purchase_quantity();
    if ($max > 0 && $quantity > $max) {
      return false;
    }
  }

  if (!apply_filters('woocommerce_update_cart_validation', true, $cart_item_key, $cart_item, $quantity)) {
    return false;
  }

  return $quantity;
}

// process add to cart payload
add_action('wp_loaded', 'wcpt_process_cart_payload', 15);
function wcpt_process_cart_payload()
{
  if (empty($_REQUEST['wcpt_payload'])) {
    return;
  }

  // clear cart
  if (!empty($_REQUEST['wcpt_payload']['clear_cart'])) {
    WC()->cart->empty_cart();
    return;
  }

  if (empty($_REQUEST['wcpt_payload']['products'])) {
    return;
  }

  $_REQUEST['_wcpt_payload'] = $_REQUEST['wcpt_payload']; // original will be mutated

  add_filter('woocommerce_add_error', 'wcpt__woocommerce_add_error', 10);

  // addons - official Woocommerce Product Addons
  if (
    class_exists('WC_Product_Addons_Helper') ||
    function_exists('get_product_addons')
  ) {
    // don't need to sync with product loop, each product addon name is based on product id
    if (!empty($_REQUEST['wcpt_payload']['addons'])) {
      foreach ($_REQUEST['wcpt_payload']['addons'] as $product_id => $addons) {
        foreach ($addons as $key => $val) {
          $_POST[$key] = $val;
        }
      }
    }
  }

  foreach ($_REQUEST['wcpt_payload']['products'] as $product_id => $qty) {

    $product_id = apply_filters('woocommerce_add_to_cart_product_id', absint($product_id));
    $adding_to_cart = wc_get_product($product_id);

    if (!$adding_to_cart) {
      continue;
    }

    // overwrite / remove

    if (!empty($_REQUEST['wcpt_payload']['overwrite_cart_qty'])) {
      $cart = WC()->instance()->cart;
      $found = false;
      $cart_contents = $cart->get_cart_contents();

      foreach ($cart_contents as $key => $item) {
        if ($item['product_id'] == $product_id) {
          if ( // product variation 
            $item['variation_id'] &&
            isset($_REQUEST['wcpt_payload']['variations']) &&
            !empty($_REQUEST['wcpt_payload']['variations'][$product_id]) &&
            !isset($_REQUEST['wcpt_payload']['variations'][$product_id][$item['variation_id']])
          ) {
            // request is meant to set qty for another variation of this variable product
            continue;
          }

          if ($item['variation_id']) {
            if (
              isset($_REQUEST['wcpt_payload']['variations']) &&
              isset($_REQUEST['wcpt_payload']['variations'][$product_id][$item['variation_id']])
            ) {
              $variation_qty = wcpt_overwrite_cart_quantity(
                $_REQUEST['wcpt_payload']['variations'][$product_id][$item['variation_id']],
                $key,
                $item
              );
              unset($_REQUEST['wcpt_payload']['variations'][$product_id][$item['variation_id']]);

              // Rejected quantities must not be written and must not fall through to add.
              if (false === $variation_qty) {
                $found = true;
                continue;
              }

              $cart->set_quantity($key, $variation_qty);
              $found = true;
              continue;

            } else {
              continue;
            }
          }

          $line_qty = wcpt_overwrite_cart_quantity($qty, $key, $item);
          // Rejected quantities must not be written and must not fall through to add.
          if (false === $line_qty) {
            $found = true;
            continue;
          }

          $cart->set_quantity($key, $line_qty);
          $found = true;
        }
      }

      // variations still left for 'Add'
      if (
        $adding_to_cart->get_type() === 'variable' &&
        isset($_REQUEST['wcpt_payload']['variations']) &&
        isset($_REQUEST['wcpt_payload']['variations'][$product_id])
      ) {
        // these variation removal requests could not be dealt with because they didn't exist in the cart to being with
        foreach ($_REQUEST['wcpt_payload']['variations'][$product_id] as $variation_id => $variation_qty) {
          if ($variation_qty == '0') {
            unset($_REQUEST['wcpt_payload']['variations'][$product_id][$variation_id]);
          }
        }

        if (count($_REQUEST['wcpt_payload']['variations'][$product_id])) {
          $found = false;
        }
      }

      if ( // no need to proceed to the 'Add' logic if:
        $qty === '0' || // - we were just removing this product (though maybe didn't find it)
        $found // - did find and modify the quantity
      ) {
        continue;
      }
    }

    // add

    // -- measurement
    $clear_measurement = array();
    if (
      !empty($_REQUEST['wcpt_payload']['measurement']) &&
      !empty($_REQUEST['wcpt_payload']['measurement'][$product_id])
    ) {
      foreach ($_REQUEST['wcpt_payload']['measurement'][$product_id] as $key => $val) {
        $_REQUEST[$key] = $val;
        $_POST[$key] = $val;

        $clear_measurement[] = $key;
      }
    }

    // -- name your price
    $_REQUEST['nyp'] = $_POST['nyp'] = 0; // clear nyp
    if (
      !empty($_REQUEST['wcpt_payload']['nyp']) &&
      !empty($_REQUEST['wcpt_payload']['nyp'][$product_id])
    ) {
      $_REQUEST['nyp'] = $_POST['nyp'] = $_REQUEST['wcpt_payload']['nyp'][$product_id];
    }

    // -- addons - Woocommerce Custom Product Addons
    $clear_addons = array();
    if (
      !empty($_REQUEST['wcpt_payload']['addons']) &&
      !empty($_REQUEST['wcpt_payload']['addons'][$product_id]) &&
      function_exists('wcpa_is_wcpa_product')
    ) {
      foreach ($_REQUEST['wcpt_payload']['addons'][$product_id] as $key => $val) {
        $_REQUEST[$key] = $_POST[$key] = $val;

        $clear_addons[] = $key;
      }
    }

    // -- product data
    $_REQUEST['product_id'] = $product_id;

    $add_to_cart_handler = apply_filters('woocommerce_add_to_cart_handler', $adding_to_cart->get_type(), $adding_to_cart);

    // Variable product handling
    if ('variable' === $add_to_cart_handler) {

      if ( // variation ID not provided in payload
        empty($_REQUEST['wcpt_payload']['variations']) ||
        empty($_REQUEST['wcpt_payload']['variations'][$product_id])
      ) {
        wc_add_notice(esc_attr__('Please select some product options before adding this product to your cart.', 'woocommerce'), 'error');

      } else { // variation ID provided

        foreach ($_REQUEST['wcpt_payload']['variations'][$product_id] as $variation_id => $variation_qty) {
          $_REQUEST['variation_id'] = $variation_id;
          $variation = wc_get_product($_REQUEST['variation_id']);
          $_REQUEST['quantity'] = $variation_qty ? $variation_qty : $variation->get_min_purchase_quantity();

          // unpollute $_REQ
          foreach ($variation->get_attributes() as $key => $val) {
            unset($_REQUEST['attribute_' . $key]);
          }

          // add user entered attributes
          if (!empty($_REQUEST['wcpt_payload']['attributes'][$variation_id])) {
            $_REQUEST += $_REQUEST['wcpt_payload']['attributes'][$variation_id];
            wcpt_woo_hack_invoke_private_method('WC_Form_Handler', 'add_to_cart_handler_variable', $product_id);

            // or give error if no attributes
          } else {
            wc_add_notice(esc_attr__('Please select some product options before adding this product to your cart.', 'woocommerce'), 'error');

          }

          unset($_REQUEST['variation_id']);
          unset($_REQUEST['quantity']);
        }

      }

      continue;
    }

    if (!$qty) {
      $qty = $adding_to_cart->get_min_purchase_quantity();
    }

    $_REQUEST['wcpt_payload']['quantity'] = $_REQUEST['quantity'] = $_POST['post'] = $qty;

    // Grouped Products
    if ('grouped' === $add_to_cart_handler) {
      wcpt_woo_hack_invoke_private_method('WC_Form_Handler', 'add_to_cart_handler_grouped', $product_id);

      // Custom Handler
    } elseif (has_action('woocommerce_add_to_cart_handler_' . $add_to_cart_handler)) {
      do_action('woocommerce_add_to_cart_handler_' . $add_to_cart_handler, $product_id);

      // Simple Products
    } else {
      wcpt_woo_hack_invoke_private_method('WC_Form_Handler', 'add_to_cart_handler_simple', $product_id);
    }

    // clear addons
    foreach ($clear_addons as $key) {
      unset($_REQUEST[$key]);
      unset($_POST[$key]);
    }

    // clear measurement
    foreach ($clear_measurement as $key) {
      unset($_REQUEST[$key]);
      unset($_POST[$key]);
    }

  }

  remove_filter('woocommerce_add_error', 'wcpt__woocommerce_add_error', 10);
}

// helper
function wcpt_woo_hack_invoke_private_method($class_name, $methodName)
{
  if (version_compare(phpversion(), '5.3', '<')) {
    throw new Exception('PHP version does not support ReflectionClass::setAccessible()', __LINE__);
  }

  $args = func_get_args();
  unset($args[0], $args[1]);
  $reflection = new ReflectionClass($class_name);
  $method = $reflection->getMethod($methodName);
  // No-op since PHP 8.1; deprecated (and noisy) since PHP 8.5.
  if (PHP_VERSION_ID < 80100) {
    $method->setAccessible(true);
  }

  $args = array_merge(array(new $class_name), $args);

  return call_user_func_array(array($method, 'invoke'), $args);
}

// error - product
add_filter('woocommerce_add_error', 'wcpt__woocommerce_add_error');
function wcpt__woocommerce_add_error($message)
{
  if (
    !empty($_REQUEST['wcpt_payload']) &&
    !empty($_REQUEST['product_id'])
  ) {
    $product = wc_get_product($_REQUEST['product_id']);
    $title = $product->get_title();

    if (
      $product->get_type() == 'variable' &&
      !empty($_REQUEST['variation_id'])
    ) {
      $title = get_the_title($_REQUEST['variation_id']);
    }

    ob_start();
    ?>
      <span class="wcpt-error-product-name">
        <?php
        echo esc_html($title);
        ?>
      </span>
      <?php
      $title_mkp = ob_get_clean();

      if (false === strpos($message, $title_mkp)) {
        $message = $title_mkp . $message;
      }
  }

  return $message;
}

/* ajax add to cart */
add_action('wc_ajax_wcpt_add_to_cart', 'wcpt_add_to_cart');
add_action('wp_ajax_wcpt_add_to_cart', 'wcpt_add_to_cart');
add_action('wp_ajax_nopriv_wcpt_add_to_cart', 'wcpt_add_to_cart');
function wcpt_add_to_cart()
{
  if (
    !empty($_POST['return_notice']) &&
    $_POST['return_notice'] == "false"
  ) {
    wp_die();
  }

  // success
  if (wc_notice_count('success')) {
    ob_start();
    woocommerce_mini_cart();
    $mini_cart = ob_get_clean();

    $cart_items = WC()->cart->get_cart();
    $in_cart = array();

    foreach ($cart_items as $item => $values) {
      if (!empty($values['variation_id'])) {
        if (empty($in_cart[$values['product_id']])) {
          $in_cart[$values['product_id']] = array();
        }
        $in_cart[$values['product_id']][$values['variation_id']] = $values['quantity'];

      } else {
        $in_cart[$values['product_id']] = $values['quantity'];
      }
    }

    $table_data = array(
      'success' => true,
      'fragments' => apply_filters(
        'woocommerce_add_to_cart_fragments',
        array(
          'div.widget_shopping_cart_content' => '<div class="widget_shopping_cart_content">' . $mini_cart . '</div>',
        )
      ),
      'cart_hash' => apply_filters('woocommerce_add_to_cart_hash', WC()->cart->get_cart_for_session() ? md5(json_encode(WC()->cart->get_cart_for_session())) : '', WC()->cart->get_cart_for_session()),
      'cart_quantity' => WC()->cart->get_cart_contents_count(),
      'in_cart' => $in_cart,
    );

    // error
  } else {
    $table_data = array(
      'error' => true,
    );

  }

  // get notice markup
  $table_data['notice'] = "";
  if (wc_notice_count()) {
    ob_start();
    wc_print_notices();
    $table_data['notice'] = ob_get_clean();
  }

  wp_send_json($table_data);
}

/* cart widget */
add_action('wp_ajax_wcpt_cart_widget', 'wcpt_cart_widget');
add_action('wp_ajax_nopriv_wcpt_cart_widget', 'wcpt_cart_widget');
function wcpt_cart_widget()
{
  wp_die(include_once(WCPT_PLUGIN_PATH . 'templates/cart-widget.php'));
}

function wcpt_get_product_details_in_cart_including_variations($product_id)
{
  $result = array(
    "quantity" => 0,
    "cart_item_keys_arr" => array(),
  );
  $cart_contents = WC()->cart->get_cart();
  foreach ($cart_contents as $cart_item_key => $item_details) {
    if ($product_id === $item_details["product_id"]) {
      $result["cart-item-keys-arr"][] = $cart_item_key;
      $result["quantity"] += $item_details["quantity"];
    }
  }
  return $result;
}

add_action('wp_ajax_nopriv_wcpt_get_cart', 'wcpt_get_cart');
add_action('wp_ajax_wcpt_get_cart', 'wcpt_get_cart');
function wcpt_get_cart()
{
  wp_send_json(WC()->cart->get_cart());
}

/**
 * Enable the shortcode
 */
add_shortcode('product_table', 'wcpt_shortcode_product_table');
function wcpt_shortcode_product_table($atts = array())
{
  if (
    !class_exists('WooCommerce') ||
    !empty($GLOBALS['wcpt_table_instance'])
  ) {
    return;
  }

  foreach ($atts as $key => &$val) {
    if (!in_array($key, $GLOBALS['wcpt_permitted_shortcode_attributes'])) {
      unset($atts[$key]);
    }
  }

  if (empty($atts['id'])) {
    $post_title = !empty($atts['name']) ? $atts['name'] : (!empty($atts['title']) ? $atts['title'] : '');
    $atts['id'] = wcpt_get_table_id_from_name($post_title);
  }

  if (empty($atts['id'])) {
    return;
  }

  // Start the query monitor timer
  if (defined('WCPT_DEV') && WCPT_DEV) {
    do_action('qm/start', 'product table id: ' . $atts['id']);
  }

  // gets table data, applies filters and caches in global variable
  $GLOBALS['wcpt_table_data'] = wcpt_get_table_data($atts['id'], 'view');

  // apply filters to shortcode attributes
  $atts = apply_filters('wcpt_shortcode_attributes', (array) $atts, $GLOBALS['wcpt_table_data']);

  if (
    $error_message = wcpt_sc_error_checks($GLOBALS['wcpt_table_data'], $atts)
  ) {
    $markup = is_user_logged_in() ? $error_message : '';

  } else {
    if (!empty($GLOBALS['product'])) {
      $prev_global__product = $GLOBALS['product'];
    }
    if (!empty($GLOBALS['post'])) {
      $prev_global__post = $GLOBALS['post'];
    }

    require_once(WCPT_PLUGIN_PATH . 'class-wc-shortcode-product-table.php');
    $GLOBALS['wcpt_table_instance'] = new WC_Shortcode_Product_Table($atts);
    do_action('wcpt_before_product_table_is_processed');
    $content = wcpt_remove_product_table_shortcode($GLOBALS['wcpt_table_instance']->get_content());
    // Owner shortcodes are expanded in the templates that print them.
    // Do not run do_shortcode() over the assembled table: visitor-reflected
    // values in that HTML would be parsed as shortcodes.
    $markup = apply_filters('wcpt_markup', $content);
    do_action('wcpt_after_product_table_is_processed');

    unset($GLOBALS['wcpt_table_data']);
    unset($GLOBALS['wcpt_table_instance']);
    do_action('wcpt_shortcode_finished', $atts);

    if (!empty($prev_global__product)) {
      $GLOBALS['product'] = $prev_global__product;
    }
    if (!empty($prev_global__post)) {
      $GLOBALS['post'] = $prev_global__post;
    }

  }

  // Stop the query monitor timer
  if (defined('WCPT_DEV') && WCPT_DEV) {
    do_action('qm/stop', 'product table id: ' . $atts['id']);
  }

  $markup = str_replace("\n", "", $markup);

  if (
    !defined('WCPT_PRO') &&
    $markup !== '' &&
    !wp_doing_ajax() &&
    wcpt_is_wc_product_archive_page() &&
    is_user_logged_in() &&
    current_user_can('manage_options') &&
    !get_user_meta(get_current_user_id(), 'wcpt_lite_archive_admin_notice_dismissed', true)
  ) {
    static $wcpt_lite_archive_admin_notice_shown = false;
    if (!$wcpt_lite_archive_admin_notice_shown) {
      $wcpt_lite_archive_admin_notice_shown = true;
      $markup = wcpt_get_lite_archive_admin_notice_html() . $markup;
    }
  }

  return $markup;
}

function wcpt_get_table_id_from_name($post_title)
{
  $id = '';

  $loop = new WP_Query(
    array(
      'posts_per_page' => 1,
      'post_type' => 'wc_product_table',
      'post_status' => 'publish',
      'title' => $post_title,
      'fields' => 'ids',
    )
  );

  if ($loop->have_posts()) {
    $id = $loop->posts[0];
  }

  wp_reset_postdata();

  return $id;
}

function wcpt_remove_product_table_shortcode($content)
{
  if (FALSE === strpos($content, '[product_table')) {
    return $content;
  }

  return preg_replace('/\[product_table(.*?)\]/s', '', $content);
}

/**
 * Expand shortcodes in one shop-owner string (a text element, label, HTML
 * element, product excerpt). Never call this on HTML that already contains
 * visitor-supplied values.
 *
 * Placeholders such as [term] and [stock] are held aside so a shortcode
 * attribute can contain them, then put back for the caller to replace.
 */
function wcpt_expand_owner_shortcodes($text)
{
  $text = str_replace(array('“', '”'), '"', (string) $text);

  if ($text === '' || strpos($text, '[') === false) {
    return $text;
  }

  $placeholders = array(
    '[custom_field_value]',
    '[displayed_results]',
    '[wcpt_displayed_results]',
    '[product_menu_order]',
    '[parent_menu_order]',
    '[result-count-html-class]',
    '[variation_name]',
    '[percent_diff]',
    '[product_name]',
    '[product_slug]',
    '[product_sku]',
    '[parent_slug]',
    '[parent_name]',
    '[parent_sku]',
    '[product_url]',
    '[product_id]',
    '[total_results]',
    '[first_result]',
    '[last_result]',
    '[wcpt_total_results]',
    '[wcpt_first_result]',
    '[wcpt_last_result]',
    '[price_diff]',
    '[variation_id]',
    '[parent_id]',
    '[parent_url]',
    '[menu_order]',
    '[custom_field]',
    '[site_url]',
    '[page_url]',
    '[attribute]',
    '[taxonomy]',
    '[/link]',
    '[filter]',
    '[option]',
    '[title]',
    '[stock]',
    '[term]',
    '[name]',
    '[slug]',
    '[sku]',
    '[url]',
    '[min]',
    '[max]',
    '[link]',
    '[id]',
    '[kw]',
    '[n]',
    '[c]',
  );

  $tokens = array();
  foreach ($placeholders as $i => $placeholder) {
    if (strpos($text, $placeholder) === false) {
      continue;
    }
    $token = "\x1A" . 'WCPTPH' . $i . "\x1A";
    $tokens[$token] = $placeholder;
    $text = str_replace($placeholder, $token, $text);
  }

  $text = wcpt_remove_product_table_shortcode($text);
  $text = do_shortcode($text);

  if ($tokens) {
    $text = str_replace(array_keys($tokens), array_values($tokens), $text);
  }

  return $text;
}

/**
 * Process styles from $table_data of a table
 */
include(WCPT_PLUGIN_PATH . 'style-functions.php');

/**
 * Element types are template filenames. Only a plain name can be included.
 */
function wcpt_safe_element_type($type)
{
  $type = (string) $type;
  if (!preg_match('/^[A-Za-z0-9_-]+$/', $type)) {
    return '';
  }

  return $type;
}

function wcpt_safe_template_filename($filename)
{
  $filename = (string) $filename;
  if (!preg_match('/^[A-Za-z0-9_-]+\.php$/', $filename)) {
    return '';
  }

  return $filename;
}

function wcpt_allowed_element_template_path($path, $filename = '')
{
  if (!$path || !is_string($path)) {
    return '';
  }

  $real_path = realpath($path);
  if (!$real_path || !is_file($real_path)) {
    return '';
  }

  $real_path = wp_normalize_path($real_path);
  $filename = wcpt_safe_template_filename($filename);
  if ($filename !== '' && basename($real_path) !== $filename) {
    return '';
  }

  $directories = array(
    WCPT_PLUGIN_PATH . 'templates',
    WCPT_PLUGIN_PATH . 'pro/templates',
    get_stylesheet_directory() . '/wc-product-table',
    get_template_directory() . '/wc-product-table',
  );

  // Addon elements (the grid/list switcher, favorites) live in their own plugin folders.
  // The element name is already limited to a plain filename, so this cannot follow a path.
  if (defined('WP_PLUGIN_DIR')) {
    $directories[] = WP_PLUGIN_DIR;
  }
  if (defined('WPMU_PLUGIN_DIR')) {
    $directories[] = WPMU_PLUGIN_DIR;
  }

  foreach ($directories as $directory) {
    $real_directory = realpath($directory);
    if (!$real_directory) {
      continue;
    }

    $real_directory = trailingslashit(wp_normalize_path($real_directory));
    if (strpos($real_path, $real_directory) === 0) {
      return $real_path;
    }
  }

  return '';
}

function wcpt_element_template_path($type)
{
  $type = wcpt_safe_element_type($type);
  if ($type === '') {
    return '';
  }

  $template_file_name = $type . '.php';
  $template_path = '';
  $default_template_path = WCPT_PLUGIN_PATH . 'templates/' . $template_file_name;
  $pro_template_path = WCPT_PLUGIN_PATH . 'pro/templates/' . $template_file_name;

  if (file_exists($default_template_path)) {
    $template_path = $default_template_path;
  } else if (file_exists($pro_template_path)) {
    $template_path = $pro_template_path;
  }

  $template_path = apply_filters('wcpt_template', $template_path, $template_file_name);

  return wcpt_allowed_element_template_path($template_path, $template_file_name);
}

function wcpt_strip_unsafe_element_types($data)
{
  if (!is_array($data)) {
    return $data;
  }

  if (isset($data['type']) && is_string($data['type']) && wcpt_safe_element_type($data['type']) === '') {
    $data['type'] = '';
  }

  foreach ($data as $key => $value) {
    if (is_array($value)) {
      $data[$key] = wcpt_strip_unsafe_element_types($value);
    }
  }

  return $data;
}

/**
 * Parse block editor template
 */
function wcpt_parse_2($template, $product = false)
{

  if (gettype($template) !== 'array') {
    // A string here is shop-owner text (a heading, label, or message).
    // The array path builds element HTML and must not be shortcoded: that
    // HTML can already contain visitor-supplied values.
    if (!is_string($template)) {
      return $template;
    }

    return wcpt_expand_owner_shortcodes($template);
  }

  if (!$product && isset($GLOBALS['product'])) {
    $product = $GLOBALS['product'];
  }

  $markup = '';
  // parse rows
  foreach ($template as $row) {
    // row condition
    if (
      defined('WCPT_PRO') &&
      !empty($row['condition']) &&
      !wcpt_condition($row['condition'])
    ) {
      continue;
    }

    // row condition
    if (empty($row['html_class'])) {
      $row['html_class'] = '';
    }

    $row_markup = '';

    // determine column count (block editor uses column_count)
    $column_count = !empty($row['column_count']) ? (int) $row['column_count'] : 1;

    // 2-column (or multi-column) layout using new columns structure
    if (
      $column_count > 1 &&
      !empty($row['columns']) &&
      !empty($row['columns']['elements']) &&
      is_array($row['columns']['elements'])
    ) {
      $columns = $row['columns']['elements'];

      $horizontal_alignment = !empty($row['columns']['horizontal_alignment']) ? $row['columns']['horizontal_alignment'] : 'justify';
      $vertical_alignment = !empty($row['columns']['vertical_alignment']) ? $row['columns']['vertical_alignment'] : 'auto';
      $width = !empty($row['columns']['width']) ? $row['columns']['width'] : 'auto';
      if ($width === '50%') {
        $width_class = 'equal';
      } else {
        $width_class = str_replace('%', '', (string) $width);
      }

      $row_markup .= '<div class="wcpt-row-columns wcpt-row-columns--columns-' . $column_count .
        ' wcpt-row-columns--align-' . esc_attr($horizontal_alignment) .
        ' wcpt-row-columns--width-' . esc_attr($width_class) .
        ' wcpt-row-columns--valign-' . esc_attr($vertical_alignment) . '">';

      // iterate columns (keys may be 0/1 or 1/2 depending on how JSON was encoded)
      foreach ($columns as $col_key => $column_rows) {

        if (empty($column_rows) || !is_array($column_rows)) {
          continue;
        }

        $col_index = (int) $col_key;
        if ($col_index < 1) {
          $col_index = $col_index + 1; // normalize 0-based keys to 1-based
        }

        $row_markup .= '<div class="wcpt-row-column wcpt-row-column--' . $col_index . '">';

        // each nested row inside this column
        foreach ($column_rows as $column_row) {
          if (empty($column_row) || !is_array($column_row)) {
            continue;
          }

          $row_markup .= '<div class="wcpt-item-row">';

          foreach ($column_row as $element) {
            if (!$element = apply_filters('wcpt_element', $element)) {
              continue;
            }

            $template_path = wcpt_element_template_path(isset($element['type']) ? $element['type'] : '');
            if (!$template_path) {
              continue;
            }

            wcpt_parse_style_2($element);

            $element_markup = wcpt_parse_ctx_2($element, $template_path, $element['type'], $product);

            $row_markup .= apply_filters('wcpt_element_markup', $element_markup, $element);
          }

          $row_markup .= '</div>'; // .wcpt-item-row
        }

        $row_markup .= '</div>'; // .wcpt-row-column
      }

      $row_markup .= '</div>'; // .wcpt-row-columns

      // if we successfully rendered from columns, skip legacy flat elements
    } else {
      // legacy / 1-column layout: parse flat elements
      if (!empty($row['elements']) && gettype($template) == 'array') {
        foreach ($row['elements'] as $element) {
          if (!$element = apply_filters('wcpt_element', $element)) {
            continue;
          }

          $template_path = wcpt_element_template_path(isset($element['type']) ? $element['type'] : '');
          if (!$template_path) {
            continue;
          }

          wcpt_parse_style_2($element);

          $element_markup = wcpt_parse_ctx_2($element, $template_path, $element['type'], $product);

          $row_markup .= apply_filters('wcpt_element_markup', $element_markup, $element);
        }
      }
    }

    if ($row_markup) {
      $markup .= '<div class="wcpt-item-row wcpt-' . (isset($row['id']) ? $row['id'] : '') . ' ' . (isset($row['html_class']) ? $row['html_class'] : '') . '">' . $row_markup . '</div>';
      wcpt_parse_style_2($row);
    }
  }

  return $markup;
}

function wcpt_parse_ctx_2($element, $elm_tpl, $elm_type, $product = false)
{
  $elm_type = wcpt_safe_element_type($elm_type);
  $elm_tpl = wcpt_allowed_element_template_path($elm_tpl, $elm_type !== '' ? $elm_type . '.php' : '');
  if (!$elm_tpl) {
    return;
  }

  // Stored element JSON can contain the same names as these locals. Drop them
  // before extract so a saved value cannot replace the path that was checked.
  if (is_array($element)) {
    unset($element['elm_tpl'], $element['elm_type'], $element['element'], $element['product']);
    extract($element, EXTR_SKIP);
  }
  ob_start();

  if (empty($html_class)) {
    $html_class = '';
  }

  if (!empty($element['id'])) {
    $html_class .= ' wcpt-' . $element['id'];
  }

  $elm_tpl = wcpt_allowed_element_template_path($elm_tpl, $elm_type !== '' ? $elm_type . '.php' : '');
  if (!$elm_tpl) {
    ob_end_clean();
    return;
  }

  include $elm_tpl;
  return ob_get_clean();
}

/**
 * Helper: get all elements from a row, including new nested column layout.
 * Preserves backward compatibility by always including flat $row['elements'].
 */
function wcpt_row_get_all_elements_2($row)
{
  $all = array();

  if (!empty($row['elements']) && is_array($row['elements'])) {
    foreach ($row['elements'] as $element) {
      if (!empty($element)) {
        $all[] = $element;
      }
    }
  }

  if (
    !empty($row['column_count']) &&
    (int) $row['column_count'] > 1 &&
    !empty($row['columns']) &&
    !empty($row['columns']['elements']) &&
    is_array($row['columns']['elements'])
  ) {
    foreach ($row['columns']['elements'] as $column_rows) {
      if (empty($column_rows) || !is_array($column_rows)) {
        continue;
      }
      foreach ($column_rows as $column_row) {
        if (empty($column_row) || !is_array($column_row)) {
          continue;
        }
        foreach ($column_row as $element) {
          if (!empty($element)) {
            $all[] = $element;
          }
        }
      }
    }
  }

  return $all;
}

/**
 * Error checking for shortcode - in case user has made some mistake
 */
function wcpt_sc_error_checks($table_data, $atts)
{
  $message = '';

  if (empty($table_data)) {
    $message = __('No product table settings were found for this id. Please try clicking the "Save settings" button at the bottom of the table editor page to save your table settings. If you have already done this and the issue still persists, the cause may be incompatibility with another script on your site. In that case you should contact the plugin developer <a href="https://wcproducttable.com/support/">here</a> for prompt support.', 'wc-product-table');

  } else if (
    (
      empty($table_data['columns']['laptop']) ||
      !is_array($table_data['columns']['laptop']) ||
      !count($table_data['columns']['laptop'])
    ) &&
    (
      empty($atts['form_mode'])
    )
  ) {
    $message = __('It appears you have not set any Laptop Columns for your product table. Without any columns, your table does not have any content to display. Please follow these steps:
                    <ol>
                      <li>Go to the table editor → Columns tab → Laptop Columns section and use the \'Add a Column\' button to add at least one column.</li>
                      <li>Within this column that you have added, either in the \'Heading\' or \'Cell template\' please add at least one element using the \'+ Add Element\' button. Otherwise this column will simply be empty.</li>
                      <li>Save your table settings after following the above two steps, and then reload this page.</li>
                    </ol>
                    If you have created at least one Laptop Column, with at least one element in it, and your table is saved, this warning message will be removed and your table will be presented. Please visit the <a href="https://wcproducttable.com/tutorials" target="_blank">plugin\'s  tutorials</a> for a clear guide on how to use this plugin and get the most out of it.', 'wc-product-table');

  } else if (
    wcpt_device_columns_empty($table_data['columns']['laptop']) &&
    empty($atts['form_mode'])
  ) {
    $message = __('While you have created at least one column in the Laptop Columns section for this table, it seems you have not created any elements in the columns. Please create at least one element in at least one Laptop Column for this table, then save your table settings and reload this page to see your table.', 'wc-product-table');

  }

  if (
    $message &&
    (
      !$table_data ||
      current_user_can('edit_wc_product_table', (int) $table_data['id'])
    )
  ) {
    return '<div class="wcpt-notice"><span class="wcpt-notice-heading">' . __('WooCommerce Product Table Notice', 'wc-product-table') . '</span>' . $message . '</div>';

  } else {
    return false;

  }

}

/**
 * Error checking for shortcode - in case user has made some mistake
 */
function wcpt_device_columns_empty($device_columns)
{
  $no_element = true;
  foreach ($device_columns as $column) {
    // iterate rows
    //-- heading
    if (isset($column['heading']['content'])) {
      foreach ($column['heading']['content'] as $row) {
        $elements = wcpt_row_get_all_elements_2($row);
        if (!empty($elements)) {
          $no_element = false;
        }
      }
    }
    if (
      !empty($column['heading']['sorting']['enabled']) ||
      !empty($column['heading']['tooltip']['enabled'])
    ) {
      $no_element = false;
    }
    //-- cell
    if (isset($column['cell']['template'])) {
      foreach ($column['cell']['template'] as $row) {
        $elements = wcpt_row_get_all_elements_2($row);
        if (!empty($elements)) {
          $no_element = false;
        }
      }
    }
  }

  if ($no_element) {
    return true;

  } else {
    return false;

  }

}

function wcpt_get_cheapest_variation($product, $available_variations)
{

  $lowest_price = false;
  $variation_id = false;

  foreach ($available_variations as $variation_details) {
    if (false === $lowest_price || $variation_details['display_price'] < $lowest_price) {
      $lowest_price = $variation_details['display_price'];
      $variation_id = $variation_details['variation_id'];
    }
  }

  return wc_get_product($variation_id);
}

function wcpt_get_most_expensive_variation($product, $available_variations)
{

  $highest_price = false;
  $variation_id = false;

  foreach ($available_variations as $variation_details) {
    if (false === $highest_price || $variation_details['display_price'] > $highest_price) {
      $highest_price = $variation_details['display_price'];
      $variation_id = $variation_details['variation_id'];
    }
  }

  return wc_get_product($variation_id);
}

// @TODO: check on this function
function wcpt_woocommerce_available_variation_filter($variation_details, $product, $variation)
{
  global $wcpt_table_data;

  foreach ($wcpt_table_data['columns'] as $key => $column) {
    $variation_details['column_' . $key] = wcpt_parse_2($column['template'], $product);
  }

  return $variation_details;
}

function wcpt_update_user_filters($new_filter, $single = true)
{
  $found_filter = false;

  foreach ($GLOBALS['wcpt_user_filters'] as &$filter_info) {
    if ($filter_info['filter'] !== $new_filter['filter']) {
      continue;
    }

    if (
      in_array(
        $new_filter['filter'],
        array('orderby', 'price_range', 'search', 'on_sale', 'rating', 'availability')
      )
    ) {
      $found_filter = true;
      break;
    }

    // taxonomy
    if (
      in_array($filter_info['filter'], array('taxonomy', 'attribute', 'category')) &&
      $filter_info['taxonomy'] == $new_filter['taxonomy']
    ) {
      $found_filter = true;
      break;
    }

    // custom field
    if (
      $filter_info['filter'] == 'custom_field' &&
      strtolower($filter_info['meta_key']) == strtolower($new_filter['meta_key'])
    ) {
      $found_filter = true;
      break;
    }

    // range — match the field or attribute, so two range filters stay separate
    if (
      $filter_info['filter'] == 'range' &&
      !empty($filter_info['range_key']) &&
      !empty($new_filter['range_key']) &&
      $filter_info['range_key'] === $new_filter['range_key']
    ) {
      $found_filter = true;
      break;
    }
  }

  if ($found_filter) {
    foreach ($new_filter as $key => $val) {
      // add value
      if ($key == 'values') {
        if (!$single) {
          if (!is_array($filter_info['values'])) {
            $filter_info['values'] = array();
          }

          if ($filter_info['filter'] == 'custom_field') { // avoid duplicates
            $new_filter['values'] = array_map('strtolower', $new_filter['values']);
            $filter_info['values'] = array_map('strtolower', $filter_info['values']);
          }

          $diff = array_diff($new_filter['values'], $filter_info['values']);
          $filter_info['values'] = array_merge($filter_info['values'], $diff);
        } else {
          $filter_info['values'] = $val;
        }

        // add clear label
      } else if ($key == 'clear_labels_2') {
        if (!$single) {
          if (!is_array($filter_info['clear_labels_2'])) {
            $filter_info['clear_labels_2'] = array();
          }
          if ($new_filter['clear_labels_2']) {
            foreach ($new_filter['clear_labels_2'] as $key => $val) {
              if (empty($filter_info['clear_labels_2'][$key]) || $filter_info['clear_labels_2'][$key] !== $val) {
                $filter_info['clear_labels_2'][$key] = $val;
              }
            }
          }
        } else {
          $filter_info['clear_labels_2'] = $val;
        }

        // other key
      } else {
        $filter_info[$key] = $val;

      }

    }

  } else {
    $GLOBALS['wcpt_user_filters'][] = $new_filter;

  }
}

// Relabel items
function wcpt_relabel_items(&$items, $relabels = array())
{
  foreach ($items as &$item) {
    foreach ($relabels as $relabel) {
      if (strtolower($item['item']) === strtolower($relabel['item'])) {
        $item['label'] = wcpt_parse_2($relabel['label']);
      }
    }
  }

  return $items;
}

/**
 * Print a clear-filter chip label as consistent span markup.
 *
 * clear_labels_2 values may be plain text ("Make: BMW"), price HTML in the
 * value part, or legacy structured spans from older category walker markup.
 *
 * Escaping is intentional for security scanners: filter names use esc_html();
 * any HTML in the value is limited to <span class="..."> (price currency markup).
 */
function wcpt_print_clear_filter_label($label)
{
  $label = str_replace(' : ', ': ', (string) $label);
  $allowed_html = array(
    'span' => array(
      'class' => true,
    ),
  );

  // Legacy / already-normalized chip HTML
  if (
    false !== strpos($label, 'wcpt-filter-label') ||
    false !== strpos($label, 'wcpt-selected-filter')
  ) {
    echo wcpt_neutralize_shortcode_brackets(wp_kses($label, $allowed_html));
    return;
  }

  $colon_pos = strpos($label, ':');
  if (false !== $colon_pos) {
    $filter_part = trim(substr($label, 0, $colon_pos));
    $selected_part = trim(substr($label, $colon_pos + 1));

    if ($filter_part !== '' && $selected_part !== '') {
      echo '<span class="wcpt-filter-label">' . wcpt_neutralize_shortcode_brackets(esc_html($filter_part)) . '</span>';
      echo '<span class="wcpt-separator wcpt-colon">: </span>';
      // Selected value may include currency markup from wcpt_price().
      // Brackets are encoded after kses so a later do_shortcode() pass
      // cannot treat a search keyword as a shortcode.
      echo '<span class="wcpt-selected-filter">' . wcpt_neutralize_shortcode_brackets(wp_kses($selected_part, $allowed_html)) . '</span>';
      return;
    }
  }

  // No "Filter: value" shape (e.g. availability clear label)
  echo '<span class="wcpt-selected-filter">' . wcpt_neutralize_shortcode_brackets(wp_kses($label, $allowed_html)) . '</span>';
}

/**
 * Keep the clear-filters row in the navigation before any filter is applied.
 * Fast filters fill the chips in the browser.
 */
function wcpt_print_fast_clear_filters_shell($args = array())
{
  $html_class = isset($args['html_class']) ? (string) $args['html_class'] : '';
  $reset_label = !empty($args['reset_label']) ? $args['reset_label'] : 'Clear all';
  $applied_label = isset($args['applied_label']) ? trim((string) $args['applied_label']) : '';
  $hide_clear_all = !empty($args['hide_clear_all']);
  $filter_display = (!empty($args['filter_display']) && $args['filter_display'] === 'plain_text') ? 'plain_text' : 'buttons';

  if (empty($args['border_and_padding'])) {
    $html_class .= ' wcpt-clear-filters-wrapper--no-border-and-padding';
  }
  $html_class .= ' wcpt-clear-filters--' . $filter_display;
  ?>
    <div class="wcpt-clear-filters-wrapper wcpt-clear-filters-wrapper--fast <?php echo esc_attr(trim($html_class)); ?>"
      data-wcpt-reset-label="<?php echo esc_attr($reset_label); ?>"
      data-wcpt-applied-label="<?php echo esc_attr($applied_label); ?>">
      <?php if (!$hide_clear_all): ?>
        <a href="javascript:void(0)" class="wcpt-clear-all-filters wcpt-small-device-only">
          <?php echo wcpt_icon('rotate-ccw'); ?>
          <?php echo esc_html($reset_label); ?></a>
      <?php endif; ?>
      <?php if ($applied_label !== ''): ?>
        <span class="wcpt-clear-filters-label"><?php echo esc_html($applied_label); ?></span>
      <?php endif; ?>
      <span class="wcpt-clear-filters-chips"></span>
      <?php if (!$hide_clear_all): ?>
        <a href="javascript:void(0)" class="wcpt-clear-all-filters wcpt-big-device-only">
          <?php echo wcpt_icon('rotate-ccw'); ?>
          <?php echo esc_html($reset_label); ?></a>
      <?php endif; ?>
    </div>
    <?php
}

// wcpt price
function wcpt_price($price, $trim_zeros = false)
{

  $num = number_format(
    (float) $price,
    wc_get_price_decimals(),
    wc_get_price_decimal_separator(),
    wc_get_price_thousand_separator()
  );

  if (
    $trim_zeros &&
    strstr($num, '.')
  ) {
    $num = rtrim(rtrim($num, '0'), '.');
  }

  $price = '<span class="wcpt-amount">' . $num . '</span>';
  $currency_symbol = esc_attr(get_woocommerce_currency_symbol());
  $currency = '<span class="wcpt-currency">' . $currency_symbol . '</span>';
  return str_replace(array('%1$s', '%2$s'), array($currency, $price), get_woocommerce_price_format());
}

// safari $ fix
add_filter('wcpt_element_markup', 'wcpt_safari_dollar_fix', 10, 2);
function wcpt_safari_dollar_fix($elm_markup, $elm)
{
  if (
    empty($elm['type']) ||
    $elm['type'] !== 'price' ||
    empty($elm['use_default_template'])
  ) {
    return $elm_markup;
  }

  $currency_symbol = esc_attr(get_woocommerce_currency_symbol());

  return $elm_markup;
}

// product form modal 
// triggered for: variable, addons, measurement, name your price
add_action('wc_ajax_wcpt_get_product_form_modal', 'wcpt_get_product_form_modal');
add_action('wp_ajax_nopriv_wcpt_get_product_form_modal', 'wcpt_get_product_form_modal');
add_action('wp_ajax_wcpt_get_product_form_modal', 'wcpt_get_product_form_modal');
function wcpt_get_product_form_modal()
{
  $product_id = isset($_REQUEST['product_id']) ? (int) $_REQUEST['product_id'] : 0;
  $post = $product_id ? get_post($product_id) : null;

  if (
    !$post ||
    $post->post_status !== 'publish' ||
    !in_array($post->post_type, array('product', 'product_variation'), true)
  ) {
    wp_die();
  }

  // A variation inherits its parent's password. Guests who have not unlocked
  // that product get the same empty response as for a draft.
  $protected_id = $post->post_type === 'product_variation' ? (int) $post->post_parent : (int) $post->ID;
  if (!$protected_id || post_password_required($protected_id)) {
    wp_die();
  }

  echo wcpt_get_product_form(array('id' => $product_id));
  wp_die();
}

function wcpt_get_product_form($atts)
{
  global $post;

  // Store and restore global post
  $stored_post = !empty($post) ? $post : null;

  $product_id = $atts['id'];
  $product = apply_filters('wcpt_product', wc_get_product($product_id));
  $GLOBALS['product'] = $product;

  $product_type = $product->get_type();

  ob_start();
  include(WCPT_PLUGIN_PATH . 'templates/modal_form.php');

  if ($stored_post) {
    $post = $stored_post;
  }

  return ob_get_clean();
}

function wcpt_include_descendant_slugs($slugs = array(), $taxonomy = null)
{

  if (!$slugs) {
    return array();
  }

  if (!$taxonomy) {
    $taxonomy = 'product_cat';
  }

  // convert slugs to term ids
  $term_ids = get_terms(
    array(
      'taxonomy' => $taxonomy,
      'fields' => 'ids',
      'slug' => $slugs
    )
  );

  // -- include children
  foreach ($term_ids as $term_id) {

    $child_slugs = get_terms(
      array(
        'taxonomy' => $taxonomy,
        'fields' => 'slugs',
        'child_of' => $term_id
      )
    );

    if ($child_slugs) {
      $slugs = array_merge($slugs, $child_slugs);
    }

  }

  return $slugs;
}

// icon
function wcpt_icon($icon_name, $html_class = '', $style = null, $tooltip = '', $title = '', $attrs = array(), $echo = true)
{
  $icon_file = WCPT_PLUGIN_PATH . 'assets/feather/' . $icon_name . '.svg';

  if (!file_exists($icon_file)) {
    return '';
  }

  $tooltip_html_class = '';
  if ($tooltip) {
    $tooltip_html_class = 'wcpt-tooltip';
  }

  $attr_string = '';
  if ($attrs) {
    $attr_string = ' ';
    foreach ($attrs as $key => $val) {
      $attr_string .= esc_attr($key) . '="' . esc_attr($val) . '" ';
    }
  }

  echo '<span 
      class="wcpt-icon wcpt-icon-' . esc_attr($icon_name) . ' ' . esc_attr($html_class) . ' ' . esc_attr($tooltip_html_class) . '" '
    . ($style ? ' style="' . esc_attr($style) . '"' : '') . ' '
    . ($title ? ' title="' . esc_attr($title) . '"' : '') . ' '
    . $attr_string .
    ' >';

  if ($tooltip) {
    echo '<div class="wcpt-tooltip-content-wrapper"><span class="wcpt-tooltip-content">' . $tooltip . '</span></div>';
  }

  include($icon_file);
  echo '</span>';

}

// editor tooltip 
function wcpt_editor_tooltip($content, $direction = 'bottom')
{
  echo '<span class="wcpt-tooltip" data-wcpt-direction="' . esc_attr($direction) . '"><span class="wcpt-tooltip-icon">' . wcpt_get_icon('help-circle') . '</span><span class="wcpt-tooltip-content">' . $content . '</span></span>';
}

function wcpt_get_icon($icon_name, $html_class = '', $style = null, $tooltip = '', $title = '', $attrs = array())
{
  ob_start();
  wcpt_icon($icon_name, $html_class, $style, $tooltip, $title, $attrs);
  return ob_get_clean();
}

function wcpt_get_column_by_index($column_index = 0, $device = 'laptop', &$table_data = false)
{

  $device = wcpt_resolve_column_layout_device($device, $table_data);
  $device_columns = wcpt_get_device_columns($device, $table_data);

  if (!$device_columns) {
    return false;

  } else {
    return $device_columns[$column_index];
  }

}

function wcpt_sortby_get_matching_option_index($match_user_filter, $available_options)
{
  if (!$available_options) {
    return false;
  }

  foreach ($available_options as $option_index => $option) {
    if (wcpt_check_sort_match($option, $match_user_filter)) {
      return $option_index;
    }
  }
  return false;
}

function wcpt_check_sort_match($option, $current_sorting)
{
  if (
    empty($option) ||
    !is_array($option) ||
    empty($current_sorting) ||
    !is_array($current_sorting) ||
    empty($option['orderby']) ||
    empty($current_sorting['orderby'])
  ) {
    return false;
  }

  // match begins from 'orderby'
  if ($option['orderby'] !== $current_sorting['orderby']) {
    return false;
  }

  // no other params needs to match for these (there is no optional 'order' for these)
  if (in_array($option['orderby'], array('price', 'price-desc', 'rating', 'popularity', 'rand'))) {
    return true;
  }

  // order must also match for remaining - title, custom field, sku, ID, etc
  if (strtolower(isset($option['order']) ? $option['order'] : "asc") != strtolower(isset($current_sorting['order']) ? $current_sorting['order'] : "asc")) {
    return false;
  }

  // enough match for these
  if (in_array($option['orderby'], array('title', 'menu_order', 'id', 'sku', 'sku_num', 'date', 'modified', 'content'))) {
    return true;
  }

  // custom field
  if (
    !empty($option['meta_key']) &&
    !empty($current_sorting['meta_key']) &&
    $option['meta_key'] == $current_sorting['meta_key']
  ) {
    return true;
  }

  // category
  $current_sorting__focus_category = empty($current_sorting['orderby_focus_category']) ? '' : $current_sorting['orderby_focus_category'];
  $current_sorting__ignore_category = empty($current_sorting['orderby_ignore_category']) ? '' : $current_sorting['orderby_ignore_category'];

  $option__focus_category = empty($option['orderby_focus_category']) ? '' : $option['orderby_focus_category'];
  $option__ignore_category = empty($option['orderby_ignore_category']) ? '' : $option['orderby_ignore_category'];

  if (
    $option['orderby'] == 'category' &&
    $current_sorting__focus_category == $option__focus_category &&
    $current_sorting__ignore_category == $option__ignore_category
  ) {
    return true;
  }

  // attribute
  $current_sorting__attribute = empty($current_sorting['orderby_attribute']) ? '' : $current_sorting['orderby_attribute'];
  $current_sorting__focus_attribute_terms = empty($current_sorting['orderby_ignore_attribute_term']) ? '' : $current_sorting['orderby_ignore_attribute_term'];
  $current_sorting__ignore_attribute_terms = empty($current_sorting['orderby_ignore_attribute_term']) ? '' : $current_sorting['orderby_ignore_attribute_term'];

  $option__attribute = empty($option['orderby_attribute']) ? '' : $option['orderby_attribute'];
  $option__focus_attribute_terms = empty($option['orderby_ignore_attribute_term']) ? '' : $option['orderby_ignore_attribute_term'];
  $option__ignore_attribute_terms = empty($option['orderby_ignore_attribute_term']) ? '' : $option['orderby_ignore_attribute_term'];

  if (
    in_array($option['orderby'], array('attribute', 'attribute_num')) &&
    $current_sorting__attribute == $option__attribute &&
    $current_sorting__focus_attribute_terms == $option__focus_attribute_terms &&
    $current_sorting__ignore_attribute_terms == $option__ignore_attribute_terms
  ) {
    return true;
  }


  // taxonomy
  $current_sorting__taxonomy = empty($current_sorting['orderby_taxonomy']) ? '' : $current_sorting['orderby_taxonomy'];
  $current_sorting__focus_taxonomy_terms = empty($current_sorting['orderby_focus_taxonomy_term']) ? '' : $current_sorting['orderby_focus_taxonomy_term'];
  $current_sorting__ignore_taxonomy_terms = empty($current_sorting['orderby_ignore_taxonomy_term']) ? '' : $current_sorting['orderby_ignore_taxonomy_term'];

  $option__taxonomy = empty($option['orderby_taxonomy']) ? '' : $option['orderby_taxonomy'];
  $option__focus_taxonomy_terms = empty($option['orderby_focus_taxonomy_term']) ? '' : $option['orderby_focus_taxonomy_term'];
  $option__ignore_taxonomy_terms = empty($option['orderby_ignore_taxonomy_term']) ? '' : $option['orderby_ignore_taxonomy_term'];

  if (
    $option['orderby'] == 'taxonomy' &&
    $current_sorting__focus_taxonomy_terms == $option__focus_taxonomy_terms &&
    $current_sorting__ignore_taxonomy_terms == $option__ignore_taxonomy_terms
  ) {
    return true;
  }

}

function wcpt_get_column_sort_filter_info()
{

  $field_name_prefix = $GLOBALS['wcpt_table_data']['id'] . '_';

  $column_index = (int) substr($_GET[$field_name_prefix . 'orderby'], 7);
  $device = isset($_GET[$field_name_prefix . 'device'])
    ? $_GET[$field_name_prefix . 'device']
    : 'laptop';
  $order = $_GET[$field_name_prefix . 'order'];

  $column = wcpt_get_column_by_index($column_index, $device);

  $filter_info = array(
    'filter' => 'orderby',
  );

  if ($column['sorting_enabled']) {
    $filter_info['orderby'] = $column['orderby'];
    $filter_info['order'] = $order;
    if ($column['orderby'] == 'meta_value' || $column['orderby'] == 'meta_value_num') {
      $filter_info['meta_key'] = $column['meta_key'];
    }

    // special case price-desc
    if ($column['orderby'] == 'price' && $order == 'DESC') {
      $filter_info['orderby'] = 'price-desc';
    }
  }

  return $filter_info;

}

/**
 * Allowed responsive filter-modal layout values.
 *
 * @return string[]
 */
function wcpt_nav_modal_filter_layout_options()
{
  return array('dropdown', 'combobox', 'split_view');
}

/**
 * Global Settings → Modals filter layout.
 * Missing/invalid on existing installs → dropdown (BC).
 *
 * @return string dropdown|combobox|split_view
 */
function wcpt_nav_modal_global_filter_layout()
{
  $settings = wcpt_get_settings_data();
  $layout = !empty($settings['modals']['filter_layout'])
    ? (string) $settings['modals']['filter_layout']
    : '';

  if (!in_array($layout, wcpt_nav_modal_filter_layout_options(), true)) {
    return 'dropdown';
  }

  return $layout;
}

/**
 * Resolve Filter Modal element override against the global default.
 *
 * @param string $element_display_mode global|dropdown|combobox|split_view|''
 * @return string dropdown|combobox|split_view
 */
function wcpt_nav_modal_resolve_filter_layout($element_display_mode = '')
{
  $override = is_string($element_display_mode) ? trim($element_display_mode) : '';
  if ($override === '' || $override === 'global') {
    return wcpt_nav_modal_global_filter_layout();
  }

  if (!in_array($override, wcpt_nav_modal_filter_layout_options(), true)) {
    return wcpt_nav_modal_global_filter_layout();
  }

  return $override;
}

/**
 * Whether a nav filter display_type uses the dropdown menu shell.
 *
 * @param string $display_type
 * @return bool
 */
function wcpt_nav_filter_display_is_menu($display_type)
{
  return in_array($display_type, array('dropdown', 'combobox'), true);
}

/**
 * Classes that expand a sidebar accordion filter on load.
 * Combobox keeps its menu closed — selection is shown in the trigger instead.
 *
 * @param string $display_type
 * @return string
 */
function wcpt_nav_filter_sidebar_open_classes($display_type)
{
  if ($display_type === 'combobox') {
    return '';
  }

  return ' wcpt-filter-open wcpt-open';
}

/**
 * Resolve nav filter display_type into HTML classes, plus option columns / button modifiers.
 *
 * @param array $args {
 *     @type string      $display_type
 *     @type string      $position
 *     @type string      $html_class
 *     @type string|int  $option_columns         1|2|3
 *     @type bool        $hide_option_input      when true, hide checkbox/radio on each option
 *     @type bool        $plain_text_header      when true on a dropdown, drop header chrome
 *     @type bool        $heading_separate_line
 *     @type string      $open_menu_on           hover|click (dropdown / combobox)
 *     @type string      $extra_container_class
 *     @type bool        $force_sidebar_dropdown force any type → accordion dropdown
 *     @type bool        $sidebar_display        opt-in: honor "row" in sidebar (BC)
 * }
 * @return array{display_type: string, container: string, heading: string, options_container: string, option: string}
 */
function wcpt_nav_filter_get_display_classes($args = array())
{
  $args = wp_parse_args($args, array(
    'display_type' => 'dropdown',
    'position' => '',
    'html_class' => '',
    'option_columns' => '1',
    'hide_option_input' => false,
    'plain_text_header' => false,
    'heading_separate_line' => false,
    'open_menu_on' => 'hover',
    'extra_container_class' => '',
    // Sidebar respects dropdown / combobox. Row needs sidebar_display opt-in
    // so older tables that stored display_type=row keep the accordion look.
    // Phone nav modal converts combobox + plain row → accordion dropdown in JS.
    // Button rows stay buttons.
    'force_sidebar_dropdown' => false,
    'sidebar_display' => false,
  ));

  $display_type = $args['display_type'];
  if (empty($display_type)) {
    $display_type = 'dropdown';
  } else if (
    !empty($args['force_sidebar_dropdown']) &&
    !empty($args['position']) &&
    $args['position'] === 'left_sidebar'
  ) {
    // Opt-in legacy: force accordion dropdown in sidebar
    $display_type = 'dropdown';
  } else if (
    $display_type === 'row' &&
    !empty($args['position']) &&
    $args['position'] === 'left_sidebar' &&
    empty($args['sidebar_display'])
  ) {
    // BC: sidebar used to coerce "row" → accordion dropdown. Only honor
    // real sidebar buttons when sidebar_display was set (new filters / editor).
    $display_type = 'dropdown';
  }

  if (wcpt_nav_filter_display_is_menu($display_type)) {
    $container = 'wcpt-dropdown wcpt-filter';
    if ($display_type === 'combobox') {
      $container .= ' wcpt-combobox';
    }
    if (!empty($args['open_menu_on']) && $args['open_menu_on'] === 'click') {
      $container .= ' wcpt-dropdown--open-on-click';
    }
    $heading = 'wcpt-dropdown-label';
    $options_container = 'wcpt-dropdown-menu';
    $option = 'wcpt-dropdown-option';
  } else {
    $container = 'wcpt-options-row wcpt-filter';
    $heading = 'wcpt-options-heading';
    $options_container = 'wcpt-options';
    $option = 'wcpt-option';
  }

  if (!empty($args['html_class'])) {
    $container .= ' ' . $args['html_class'];
  }

  if (!empty($args['extra_container_class'])) {
    $container .= ' ' . $args['extra_container_class'];
  }

  if (!empty($args['heading_separate_line']) && $display_type === 'row') {
    $container .= ' wcpt-heading-separate-line';
  }

  $columns = (string) $args['option_columns'];
  if (in_array($columns, array('2', '3'), true)) {
    $container .= ' wcpt-option-columns-' . $columns;
  }

  // Button styling applies only to "Row of buttons".
  if ($display_type === 'row') {
    $container .= ' wcpt-options-as-buttons';
  }

  if (!empty($args['hide_option_input'])) {
    $container .= ' wcpt-hide-option-input';
  }

  if (
    !empty($args['plain_text_header']) &&
    $display_type === 'dropdown'
  ) {
    $container .= ' wcpt-dropdown--plain-header';
  }

  return array(
    'display_type' => $display_type,
    'container' => $container,
    'heading' => $heading,
    'options_container' => $options_container,
    'option' => $option,
  );
}

/**
 * Data attributes for the option-list show more toggle.
 *
 * Printed only for button rows and the sidebar accordion. Dropdown and
 * combobox menus always list every option. A missing flag means off, so
 * filters saved before this option existed stay fully listed.
 *
 * @param array $args
 * @return string
 */
function wcpt_nav_filter_show_more_attrs($args = array())
{
  $args = wp_parse_args($args, array(
    'enabled' => false,
    'count' => 7,
    'more_label' => '',
    'less_label' => '',
    'display_type' => '',
    'position' => '',
  ));

  if (empty($args['enabled'])) {
    return '';
  }

  $is_button_row = $args['display_type'] === 'row';
  $is_sidebar_accordion = $args['position'] === 'left_sidebar' && $args['display_type'] === 'dropdown';
  if (!$is_button_row && !$is_sidebar_accordion) {
    return '';
  }

  $count = (int) $args['count'];
  if ($count < 1) {
    $count = 7;
  }

  $more = trim(wp_strip_all_tags(wcpt_expand_owner_shortcodes((string) $args['more_label'])));
  $less = trim(wp_strip_all_tags(wcpt_expand_owner_shortcodes((string) $args['less_label'])));
  if ($more === '') {
    $more = __('+ Show more', 'wc-product-table');
  }
  if ($less === '' || $less === 'Show less') {
    $less = __('- Show less', 'wc-product-table');
  }

  return sprintf(
    ' data-wcpt-show-more="%d" data-wcpt-show-more-label="%s" data-wcpt-show-less-label="%s"',
    $count,
    esc_attr($more),
    esc_attr($less)
  );
}

function wcpt_get_nav_filter($name, $second = false)
{
  foreach ($GLOBALS['wcpt_user_filters'] as $filter_info) {
    if ($filter_info['filter'] == $name) {
      if (!$second) {
        return $filter_info;
      } else {
        switch ($name) {
          case 'custom_field':
            if (strtolower($filter_info['meta_key']) == strtolower($second)) {
              return $filter_info;
            }
            break;

          case 'range':
            if (!empty($filter_info['range_key']) && $filter_info['range_key'] === $second) {
              return $filter_info;
            }
            break;

          default: // attribute / taxonomy / product_cat
            if ($filter_info['taxonomy'] == $second) {
              return $filter_info;
            }
            break;
        }
      }

    }
  }

  return false;
}

function wcpt_clear_nav_filter($name, $second = false)
{
  foreach ($GLOBALS['wcpt_user_filters'] as $key => &$filter_info) {
    if ($filter_info['filter'] == $name) {
      if (!$second) {
        unset($GLOBALS['wcpt_user_filters'][$key]);
      } else {
        switch ($name) {
          case 'custom_field':
            if (strtolower($filter_info['meta_key']) == strtolower($second)) {
              unset($GLOBALS['wcpt_user_filters'][$key]);
            }
            break;

          case 'range':
            if (!empty($filter_info['range_key']) && $filter_info['range_key'] === $second) {
              unset($GLOBALS['wcpt_user_filters'][$key]);
            }
            break;

          case 'availability':
            if (strtolower($filter_info['operator']) == strtolower($second)) {
              unset($GLOBALS['wcpt_user_filters'][$key]);
            }
            break;

          case 'search':
            if (
              $second == 'native' &&
              !empty($GLOBALS['wcpt_user_filters'][$key]['searches'])
            ) {
              foreach ($GLOBALS['wcpt_user_filters'][$key]['searches'] as $key2 => &$search) {
                if (!empty($search['native'])) {
                  unset($GLOBALS['wcpt_user_filters'][$key]['searches'][$key2]);
                }
              }
            }
            break;

          default: // attribute / taxonomy / product_cat
            if (!empty($filter_info['taxonomy']) && $filter_info['taxonomy'] == $second) {
              unset($GLOBALS['wcpt_user_filters'][$key]);
            }
            break;
        }
      }

    }
  }
}

function wcpt_get_sorting_html_classes($col_orderby, $col_meta_key = false, $col_orderby_attribute = false, $col_orderby_taxonomy = false)
{

  extract(wcpt_get_current_sorting());

  $col_sorted = false;

  if ($current_orderby == $col_orderby) {
    if (in_array($current_orderby, array('meta_value', 'meta_value_num'))) {
      if ($current_meta_key == $col_meta_key) {
        $col_sorted = true;
      }

    } else if (in_array($current_orderby, array('attribute', 'attribute_num'))) {
      if (
        !empty($current_orderby_attribute) &&
        !empty($col_orderby_attribute) &&
        $current_orderby_attribute == $col_orderby_attribute
      ) {
        $col_sorted = true;
      }

    } else if (in_array($current_orderby, array('rating'))) {
      // fixed order
      $current_order = 'desc';
      $col_sorted = true;

    } else {
      $col_sorted = true;
    }

  } else if ($current_orderby == 'price-desc' && $col_orderby == 'price') {
    $current_order = 'desc';
    $col_sorted = true;

  } else if (in_array($current_orderby, array('meta_value', 'meta_value_num')) && $current_meta_key == '_sku' && in_array($col_orderby, array('sku', 'sku_num'))) {
    $col_sorted = true;

  }

  if ($col_sorted) {

    // if( $col_orderby == 'rating' || $col_orderby == 'date' ){
    if ($col_orderby == 'rating') {
      return array(
        'sorting_class' => 'wcpt-sorting-' . $current_order,
        'sorting_class_asc' => 'wcpt-hide',
        'sorting_class_desc' => $current_order == 'desc' ? 'wcpt-active' : 'wcpt-inactive',
      );
    }

    return array(
      'sorting_class' => 'wcpt-sorting-' . $current_order,
      'sorting_class_asc' => $current_order == 'asc' ? 'wcpt-active' : 'wcpt-inactive',
      'sorting_class_desc' => $current_order == 'desc' ? 'wcpt-active' : 'wcpt-inactive',
    );
  }

  // column not sorted
  return array(
    'sorting_class' => '',
    'sorting_class_asc' => ($col_orderby == 'rating') ? 'wcpt-hide' : 'wcpt-inactive',
    'sorting_class_desc' => 'wcpt-inactive',
  );

}

function wcpt_get_current_sorting()
{
  $current_sorting = array();
  foreach (wcpt_get_nav_filter('orderby') as $key => $val) {
    $current_sorting['current_' . $key] = ($key == 'order') ? strtolower($val) : $val;
  }

  return $current_sorting;
}

/**
 * Stable id for a column's heading sorting config.
 * Used by rendered icon classes and instant_sort param keys — must stay in sync.
 */
function wcpt_get_column_heading_sorting_id($column, $column_index = null, $device = 'laptop')
{
  if (
    !empty($column['heading']['sorting']) &&
    is_array($column['heading']['sorting']) &&
    !empty($column['heading']['sorting']['id'])
  ) {
    return (string) $column['heading']['sorting']['id'];
  }

  if (
    isset($column['original_index']) &&
    $column['original_index'] !== '' &&
    $column['original_index'] !== null
  ) {
    return 'colsort-' . $column['original_index'];
  }

  if ($column_index !== null && $column_index !== '') {
    return 'colsort-' . $column_index . '-' . $device;
  }

  return 'colsort-' . wcpt_unique_id();
}

function wcpt_get_column_heading_extra_elements($column)
{
  $extra = array();

  if (
    !empty($column['heading']['tooltip']) &&
    is_array($column['heading']['tooltip']) &&
    !empty($column['heading']['tooltip']['enabled'])
  ) {
    $tooltip = $column['heading']['tooltip'];
    unset($tooltip['enabled']);
    $tooltip['type'] = 'tooltip__nav';
    if (empty($tooltip['id'])) {
      $tooltip['id'] = wcpt_unique_id();
    }
    if (empty($tooltip['label'])) {
      $tooltip['label'] = array(
        array(
          'style' => array(),
          'condition' => array(),
          'elements' => array(
            array(
              'type' => 'icon',
              'style' => array(),
              'name' => 'help-circle',
              'id' => wcpt_unique_id(),
            ),
          ),
          'type' => 'row',
          'id' => wcpt_unique_id(),
        ),
      );
    }
    if (!isset($tooltip['content'])) {
      $tooltip['content'] = '';
    }
    if (empty($tooltip['style']) || !is_array($tooltip['style'])) {
      $tooltip['style'] = array();
    }
    $extra[] = $tooltip;
  }

  if (
    !empty($column['heading']['sorting']) &&
    is_array($column['heading']['sorting']) &&
    !empty($column['heading']['sorting']['enabled'])
  ) {
    $sorting = $column['heading']['sorting'];
    unset($sorting['enabled']);
    $sorting['type'] = 'sorting';
    $sorting['id'] = wcpt_get_column_heading_sorting_id($column);
    $extra[] = $sorting;
  }

  return $extra;
}

/**
 * Heading content with Sorting / Tooltip tab settings injected as elements.
 */
function wcpt_get_column_heading_content($column)
{
  $content = (!empty($column['heading']['content']) && is_array($column['heading']['content']))
    ? $column['heading']['content']
    : array();

  $extra_elements = wcpt_get_column_heading_extra_elements($column);
  if (empty($extra_elements)) {
    return $content;
  }

  // Copy so we don't mutate the cached table data.
  $content = json_decode(json_encode($content), true);
  if (!is_array($content)) {
    $content = array();
  }

  if (empty($content)) {
    $content[] = array(
      'id' => wcpt_unique_id(),
      'type' => 'row',
      'condition' => array(),
      'style' => array(),
      'elements' => $extra_elements,
    );
    return $content;
  }

  if (empty($content[0]) || !is_array($content[0])) {
    $content[0] = array(
      'id' => wcpt_unique_id(),
      'type' => 'row',
      'condition' => array(),
      'style' => array(),
      'elements' => array(),
    );
  }

  if (empty($content[0]['elements']) || !is_array($content[0]['elements'])) {
    $content[0]['elements'] = array();
  }

  foreach ($extra_elements as $element) {
    $content[0]['elements'][] = $element;
  }

  return $content;
}

/**
 * Sorting settings for a column heading (tab settings preferred over block-editor element).
 */
function wcpt_get_column_heading_sorting_element($column)
{
  if (
    !empty($column['heading']['sorting']) &&
    is_array($column['heading']['sorting']) &&
    !empty($column['heading']['sorting']['enabled']) &&
    !empty($column['heading']['sorting']['orderby'])
  ) {
    $sorting = $column['heading']['sorting'];
    $sorting['type'] = 'sorting';
    $sorting['id'] = wcpt_get_column_heading_sorting_id($column);
    return $sorting;
  }

  if (empty($column['heading']['content']) || !is_array($column['heading']['content'])) {
    return null;
  }

  foreach ($column['heading']['content'] as $row) {
    $elements = wcpt_row_get_all_elements_2($row);
    if (empty($elements)) {
      continue;
    }
    foreach ($elements as $element) {
      if (
        !empty($element['type']) &&
        $element['type'] == 'sorting' &&
        !empty($element['orderby'])
      ) {
        return $element;
      }
    }
  }

  return null;
}

function wcpt_get_column_sorting_info($sort_id, $device = 'laptop')
{
  $device = wcpt_resolve_column_layout_device($device);

  if (!in_array($device, array('laptop', 'tablet', 'phone'))) {
    $device = 'laptop';
  }

  // Special case: "attribute" columns
  if (is_string($sort_id) && strpos($sort_id, 'attribute_') === 0) {
    // Remove "attribute_" from the start
    $attribute_slug = substr($sort_id, strlen('attribute_'));
    $is_numerical = false;
    // Remove "_number" from the end if present
    if (substr($attribute_slug, -7) === '_number') {
      $attribute_slug = substr($attribute_slug, 0, -7);
      $is_numerical = true;
    }

    // Only accept slugs that match registered WooCommerce global attributes.
    $registered_slugs = array();
    if (function_exists('wc_get_attribute_taxonomies')) {
      foreach (wc_get_attribute_taxonomies() as $attribute) {
        if (!empty($attribute->attribute_name)) {
          $registered_slugs[] = $attribute->attribute_name;
        }
      }
    }
    if (!in_array($attribute_slug, $registered_slugs, true)) {
      return null;
    }

    return array(
      'orderby' => $is_numerical ? 'attribute_num' : 'attribute',
      'orderby_attribute' => 'pa_' . $attribute_slug,
    );
  }

  // If the sort_id is numeric, treat it as original_index / column index
  if (is_numeric($sort_id)) {
    $columns = !empty($GLOBALS['wcpt_table_data']['columns'][$device])
      && is_array($GLOBALS['wcpt_table_data']['columns'][$device])
      ? $GLOBALS['wcpt_table_data']['columns'][$device]
      : array();
    $col_index = intval($sort_id);

    // Prefer match by original_index (what data-wcpt-sort-id uses)
    foreach ($columns as $column) {
      if (
        isset($column['original_index']) &&
        intval($column['original_index']) === $col_index
      ) {
        $sorting = wcpt_get_column_heading_sorting_element($column);
        if (
          !empty($sorting) &&
          is_array($sorting) &&
          !empty($sorting['orderby'])
        ) {
          return $sorting;
        }
        break;
      }
    }

    // Fallback: direct array index
    if (isset($columns[$col_index])) {
      $sorting = wcpt_get_column_heading_sorting_element($columns[$col_index]);
      if (
        !empty($sorting) &&
        is_array($sorting) &&
        !empty($sorting['orderby'])
      ) {
        return $sorting;
      }
    }
  }

  return null;
}

/**
 * Build column sorting config from explicit heading data-attribute GET params.
 * Used when column_{index} cannot be resolved (e.g. layout / original_index mismatch).
 */
function wcpt_get_column_sorting_info_from_request($table_id)
{
  // AJAX puts params on the query string; prefer REQUEST so GET/POST both work.
  $req = array_merge($_GET, $_REQUEST);

  if (empty($req[$table_id . '_column_orderby'])) {
    return null;
  }

  $orderby = sanitize_text_field(wp_unslash($req[$table_id . '_column_orderby']));
  if ($orderby === '') {
    return null;
  }

  $sorting = array(
    'orderby' => $orderby,
  );

  if (!empty($req[$table_id . '_column_meta_key'])) {
    $sorting['meta_key'] = sanitize_text_field(wp_unslash($req[$table_id . '_column_meta_key']));
  }

  if (!empty($req[$table_id . '_column_orderby_attribute'])) {
    $sorting['orderby_attribute'] = sanitize_text_field(wp_unslash($req[$table_id . '_column_orderby_attribute']));
  }

  if (!empty($req[$table_id . '_column_orderby_taxonomy'])) {
    $sorting['orderby_taxonomy'] = sanitize_text_field(wp_unslash($req[$table_id . '_column_orderby_taxonomy']));
  }

  return $sorting;
}

/**
 * Apply a resolved column-heading sorting config onto an orderby filter_info array.
 */
function wcpt_apply_column_sorting_to_filter_info(&$filter_info, $column_sorting, $order)
{
  if (empty($column_sorting['orderby'])) {
    return false;
  }

  $order = strtolower($order);
  if (!in_array($order, array('asc', 'desc'), true)) {
    $order = 'asc';
  }

  if ($column_sorting['orderby'] == 'price' && $order == 'desc') {
    $filter_info['orderby'] = 'price-desc';
  } else {
    $filter_info['orderby'] = $column_sorting['orderby'];
  }

  $filter_info['order'] = $order;
  $filter_info['meta_key'] = isset($column_sorting['meta_key']) ? $column_sorting['meta_key'] : false;

  if (in_array($column_sorting['orderby'], array('attribute', 'attribute_num'), true)) {
    $filter_info['orderby_attribute'] = !empty($column_sorting['orderby_attribute']) ? $column_sorting['orderby_attribute'] : false;
    $filter_info['orderby_focus_attribute_term'] = !empty($column_sorting['orderby_focus_attribute_term']) ? $column_sorting['orderby_focus_attribute_term'] : false;
    $filter_info['orderby_ignore_attribute_term'] = !empty($column_sorting['orderby_ignore_attribute_term']) ? $column_sorting['orderby_ignore_attribute_term'] : false;
    $filter_info['orderby_attribute_include_all'] = !empty($column_sorting['orderby_attribute_include_all']);
  }

  if ($column_sorting['orderby'] == 'taxonomy') {
    $filter_info['orderby_taxonomy'] = !empty($column_sorting['orderby_taxonomy']) ? $column_sorting['orderby_taxonomy'] : false;
    $filter_info['orderby_focus_taxonomy_term'] = !empty($column_sorting['orderby_focus_taxonomy_term']) ? $column_sorting['orderby_focus_taxonomy_term'] : false;
    $filter_info['orderby_ignore_taxonomy_term'] = !empty($column_sorting['orderby_ignore_taxonomy_term']) ? $column_sorting['orderby_ignore_taxonomy_term'] : false;
    $filter_info['orderby_taxonomy_include_all'] = !empty($column_sorting['orderby_taxonomy_include_all']);
  }

  return true;
}

/* get table data from post or cache */
function wcpt_get_table_data($table_id = false, $context = 'view')
{
  if ($table_id) {
    // get true wcpt post id
    if (
      get_post_type($table_id) !== 'wc_product_table' ||
      (get_post_status($table_id) !== 'publish' && $context !== 'edit')
    ) {
      return false;
    }

    $cache_key = 'wcpt_table_data_' . (int) $table_id . '_' . $context;
    if (isset($GLOBALS[$cache_key])) {
      return $GLOBALS[$cache_key];
    }

    $table_data = json_decode(get_post_meta($table_id, 'wcpt_data', true), true);
    if (!is_array($table_data)) {
      return false;
    }

    $table_data['id'] = $table_id;

    $table_data = wcpt_strip_unsafe_element_types($table_data);
    $table_data = apply_filters('wcpt_data', $table_data, $context);

    $GLOBALS[$cache_key] = $table_data;

    return $table_data;

  } else {
    // return current cached table
    return !empty($GLOBALS['wcpt_table_data']) ? $GLOBALS['wcpt_table_data'] : false;

  }
}

// ensure sc_attrs
add_filter('wcpt_data', function ($table_data, $context) {
  if (
    $context === "view" &&
    empty($table_data['query']['sc_attrs'])
  ) {
    $table_data['query']['sc_attrs'] = array();
  }
  return $table_data;
}, 10, 2);

// get price with filters applied
function wcpt_get_price_to_display($product = null)
{
  if (!$product) {
    global $product;
  }

  if (apply_filters('wcpt_product_is_on_sale', $product->is_on_sale(), $product)) {

    $price = apply_filters(
      'wcpt_product_get_sale_price',
      wc_get_price_to_display(
        $product,
        array(
          'qty' => 1,
          'price' => $product->get_sale_price(),
        )
      ),
      $product
    );

  } else {

    $price = apply_filters(
      'wcpt_product_get_regular_price',
      wc_get_price_to_display(
        $product,
        array(
          'qty' => 1,
          'price' => $product->get_regular_price(),
        )
      ),
      $product
    );

  }

  return $price;
}

// when user has added query > category to a table, this will automatically include new subcategories as well
add_filter('wcpt_data', 'wcpt_include_new_child_categories', 10, 2);
function wcpt_include_new_child_categories($table_data, $context)
{
  if (!empty($GLOBALS['sitepress'])) { // messes with WPML, ends up including translated categories
    return $table_data;
  }

  // auto-include new category children
  if (!empty($table_data) && !empty($table_data['query']['category'])) {
    $terms = wcpt_get_terms('product_cat', $table_data['query']['category'], false);
    if ($terms && !is_wp_error($terms)) {
      $term_ids = array();
      foreach ($terms as $term) {
        $term_ids[] = (string) $term->term_id;
      }

      $table_data['query']['category'] = $term_ids;
    }
  }

  return $table_data;
}

/* get columns of requested device or return false */
function wcpt_get_device_columns($device, &$table_data = false)
{
  if (!$table_data) {
    $table_data = wcpt_get_table_data();
  }

  return !empty($table_data['columns'][$device]) ? $table_data['columns'][$device] : false;
}

/* elements related */
function wcpt_get_shortcode_element_manager($shortcode_tag)
{
  if ('_filter' == substr($shortcode_tag, -7) || in_array($shortcode_tag, array('sort_by', 'result_count'))) {
    return 'navigation';
  } else {
    return 'column';
  }
}

function wcpt_get_column_elements($table_data = false)
{
  if (!$table_data) {
    $table_data = wcpt_get_table_data();
  }
  return $table_data['elements']['column'];
}

function wcpt_get_navigation_elements($table_data = false)
{
  if (!$table_data) {
    $table_data = wcpt_get_table_data();
  }
  return $table_data['elements']['navigation'];
}

/* Debug utility for console logging */

// Buffer for console log output during AJAX
$GLOBALS['wcpt_console_log_buffer'] = array();

function wcpt_console_log()
{
  $args = func_get_args();
  if (empty($args)) {
    return;
  }

  $js_code = '<script>console.log(' . implode(", ", array_map('json_encode', $args)) . ');</script>';

  $is_ajax = defined('DOING_AJAX') && DOING_AJAX;
  if ($is_ajax) {
    // Buffer output to be printed after main content
    if (!isset($GLOBALS['wcpt_console_log_buffer'])) {
      $GLOBALS['wcpt_console_log_buffer'] = array();
    }
    $GLOBALS['wcpt_console_log_buffer'][] = $js_code;
  } else {
    echo $js_code;
  }
}

// Print buffered console logs after container close, during AJAX
add_action('wcpt_container_close', 'wcpt_ajax_print_console_log');
function wcpt_ajax_print_console_log()
{
  if (defined('DOING_AJAX') && DOING_AJAX && !empty($GLOBALS['wcpt_console_log_buffer'])) {
    foreach ($GLOBALS['wcpt_console_log_buffer'] as $log) {
      echo $log;
    }
    // Clear buffer after printing
    $GLOBALS['wcpt_console_log_buffer'] = array();
  }
}


/**
 * Whether the current request has user-applied table filters.
 *
 * Ignores sort, pagination, device, and other table-state params. Uses the
 * request snapshot taken before navigation templates inject pre-selected defaults.
 */
function wcpt_table_has_applied_filters($table_id = null)
{
  if ($table_id === null) {
    $table_data = wcpt_get_table_data();
    $table_id = isset($table_data['id']) ? $table_data['id'] : '';
  }

  $table_id = (string) $table_id;
  if ($table_id === '') {
    return false;
  }

  $request = (isset($GLOBALS['wcpt_request_get_snapshot']) && is_array($GLOBALS['wcpt_request_get_snapshot']))
    ? $GLOBALS['wcpt_request_get_snapshot']
    : $_GET;

  if (empty($request) || !is_array($request)) {
    return false;
  }

  $skip_variables = apply_filters(
    'wcpt_clear_filter_skip_variables',
    array(
      'orderby',
      'order',
      'paged',
      'device',
      'sc_attrs',
      'results_per_page',
      'filtered',
      'from_shop',
      'column_orderby',
      'column_meta_key',
      'column_orderby_attribute',
      'column_orderby_taxonomy',
    )
  );

  // On sale is a real filter. The clear-filters UI skips it as table state.
  $skip_variables = array_values(array_diff((array) $skip_variables, array('on_sale')));

  $prefix = $table_id . '_';

  foreach ($request as $key => $val) {
    $key = (string) $key;

    if (strpos($key, $prefix) !== 0) {
      continue;
    }

    $suffix = substr($key, strlen($prefix));
    if ($suffix === '' || in_array($suffix, $skip_variables, true)) {
      continue;
    }

    if (
      $suffix === 'product_cat' &&
      !empty($request['wcpt_category_redirect'])
    ) {
      continue;
    }

    if (!wcpt_request_value_is_present($val)) {
      continue;
    }

    // "Show all" is the availability filter's empty state.
    if ($suffix === 'availability' && strtoupper((string) $val) === 'ALSO') {
      continue;
    }

    return true;
  }

  return false;
}

function wcpt_request_value_is_present($val)
{
  if (is_array($val)) {
    foreach ($val as $item) {
      if (wcpt_request_value_is_present($item)) {
        return true;
      }
    }
    return false;
  }

  return $val !== '' && $val !== null && $val !== false;
}

/* navigation */
function wcpt_filter_grid_combobox_types()
{
  return array(
    'sort_by',
    'results_per_page',
    'category_filter',
    'price_filter',
    'tags_filter',
    'attribute_filter',
    'custom_field_filter',
    'taxonomy_filter',
    'brand_filter',
    'availability_filter',
    'on_sale_filter',
    'rating_filter',
    'date_picker_filter',
    'range_filter',
  );
}

function wcpt_filter_grid_combobox_enabled($row)
{
  if (empty($row['ratio']) || $row['ratio'] !== 'filter_grid' || !isset($row['grid_combobox'])) {
    return false;
  }

  return !in_array($row['grid_combobox'], array(false, 0, '0', 'false', 'no', 'off', ''), true);
}

function wcpt_search_heading_is_empty($heading)
{
  if ($heading === null || $heading === false || $heading === '') {
    return true;
  }

  if (is_string($heading)) {
    return trim($heading) === '';
  }

  if (!is_array($heading)) {
    return false;
  }

  if (!$heading) {
    return true;
  }

  foreach ($heading as $row) {
    if (empty($row['elements']) || !is_array($row['elements'])) {
      continue;
    }
    foreach ($row['elements'] as $element) {
      $text = '';
      if (isset($element['text'])) {
        $text = $element['text'];
      } elseif (isset($element['html'])) {
        $text = $element['html'];
      }
      if (trim(wp_strip_all_tags((string) $text)) !== '') {
        return false;
      }
    }
  }

  return true;
}

function wcpt_filter_grid_default_heading_label($element)
{
  if (
    !empty($element['type']) &&
    $element['type'] === 'custom_field_filter' &&
    !empty($element['field_name']) &&
    trim((string) $element['field_name']) !== ''
  ) {
    return trim((string) $element['field_name']);
  }

  if (!empty($element['type']) && $element['type'] === 'range_filter') {
    if (!empty($element['source']) && $element['source'] === 'price') {
      return __('Price', 'wc-product-table');
    }
    if (
      !empty($element['source']) &&
      $element['source'] === 'attribute' &&
      !empty($element['attribute_name'])
    ) {
      $label = wc_attribute_label('pa_' . $element['attribute_name']);
      return $label ? $label : $element['attribute_name'];
    }
    if (!empty($element['field_name']) && trim((string) $element['field_name']) !== '') {
      return trim((string) $element['field_name']);
    }
    return __('Range', 'wc-product-table');
  }

  $labels = array(
    'search' => __('Search', 'wc-product-table'),
    'sort_by' => __('Sort by', 'wc-product-table'),
    'results_per_page' => __('Results per page', 'wc-product-table'),
    'category_filter' => __('Category', 'wc-product-table'),
    'price_filter' => __('Price range', 'wc-product-table'),
    'tags_filter' => __('Product tags', 'wc-product-table'),
    'attribute_filter' => '[attribute]',
    'custom_field_filter' => __('Custom field', 'wc-product-table'),
    'taxonomy_filter' => '[taxonomy]',
    'brand_filter' => __('Brand', 'wc-product-table'),
    'availability_filter' => __('Availability', 'wc-product-table'),
    'on_sale_filter' => __('On Sale', 'wc-product-table'),
    'rating_filter' => __('Rating', 'wc-product-table'),
    'date_picker_filter' => __('Date picker', 'wc-product-table'),
    'range_filter' => __('Range', 'wc-product-table'),
  );

  $type = isset($element['type']) ? $element['type'] : '';
  return isset($labels[$type]) ? $labels[$type] : '';
}

function wcpt_default_block_heading($text)
{
  return array(
    array(
      'id' => 'wcpt-heading-' . wp_unique_id(),
      'type' => 'row',
      'style' => array(),
      'html_class' => '',
      'elements' => array(
        array(
          'id' => 'wcpt-heading-text-' . wp_unique_id(),
          'type' => 'text',
          'style' => array(),
          'text' => $text,
        ),
      ),
    ),
  );
}

function wcpt_filter_grid_apply_default_heading($element)
{
  if (!wcpt_search_heading_is_empty(isset($element['heading']) ? $element['heading'] : '')) {
    return $element;
  }

  $text = wcpt_filter_grid_default_heading_label($element);
  if ($text === '') {
    return $element;
  }

  $string_heading = in_array($element['type'], array('sort_by', 'results_per_page'), true);
  $element['heading'] = $string_heading ? $text : wcpt_default_block_heading($text);

  return $element;
}

function wcpt_filter_grid_apply_combobox_element($element, $nav_row = array())
{
  if (empty($element['type']) || !is_array($element)) {
    return $element;
  }

  $open_value = isset($nav_row['grid_open_menu_on']) ? $nav_row['grid_open_menu_on'] : true;
  $open_menu_on = in_array($open_value, array(false, 0, '0', 'false', 'no', 'off', 'hover'), true) ? 'hover' : 'click';

  if (in_array($element['type'], wcpt_filter_grid_combobox_types(), true)) {
    $element['display_type'] = 'combobox';
    $element['open_menu_on'] = $open_menu_on;
    $element = wcpt_filter_grid_apply_default_heading($element);
  }

  if ($element['type'] === 'search') {
    $element['heading_separate_line'] = true;
    $element = wcpt_filter_grid_apply_default_heading($element);
  }

  return $element;
}

function wcpt_filter_grid_apply_combobox_template($template, $nav_row = array())
{
  if (!is_array($template)) {
    return $template;
  }

  foreach ($template as $index => $row) {
    if (empty($row['elements']) || !is_array($row['elements'])) {
      continue;
    }
    foreach ($row['elements'] as $element_index => $element) {
      $row['elements'][$element_index] = wcpt_filter_grid_apply_combobox_element($element, $nav_row);
    }
    $template[$index] = $row;
  }

  return $template;
}

// header
function wcpt_parse_navigation($table_data = false)
{

  if (!$table_data) {
    $table_data = wcpt_get_table_data();
  }

  if (empty($table_data['navigation'])) {
    return;
  }

  ob_start();

  $GLOBALS['wcpt_nav_columns_open'] = false;

  $has_left_sidebar = (
    isset($table_data['navigation']['laptop']['left_sidebar']) &&
    !empty($table_data['navigation']['laptop']['left_sidebar'][0]) &&
    count($table_data['navigation']['laptop']['left_sidebar'][0]['elements'])
  );

  // Wrap sidebar + main column so laptop can flex them side-by-side, and phone
  // can flatten children into one ordered flex context via display:contents.
  ?>
    <div class="wcpt-navigation-wrapper<?php echo $has_left_sidebar ? ' wcpt-navigation-wrapper--has-sidebar' : ''; ?>">
      <?php

      // laptop sidebar
      if ($has_left_sidebar) {
        //  {{maybe-always}} placeholder for hiding in responsive mode
        ?>
        <div
          class="<?php echo esc_attr(apply_filters('wcpt_nav_sidebar_class', 'wcpt-navigation wcpt-left-sidebar {{maybe-always}}')); ?>"
          style="<?php echo esc_attr(apply_filters('wcpt_nav_sidebar_style', '')); ?>">
          <?php
          echo wcpt_parse_2($table_data['navigation']['laptop']['left_sidebar']);
          ?>
        </div>
        <?php
      }
      ?>
      <div class="wcpt-nav-main">
        <div
          class="<?php echo esc_attr(apply_filters('wcpt_nav_header_class', 'wcpt-navigation wcpt-header {{maybe-always}}')); ?>"
          style="<?php echo esc_attr(apply_filters('wcpt_nav_header_style', '')); ?>"><?php

              foreach ($table_data['navigation']['laptop']['header']['rows'] as $row) {

                if (empty($row['ratio']))
                  $row['ratio'] = '100-0'; // default val
            
                if (empty($row['id'])) {
                  $row['id'] = 'navrow' . wp_rand(1000, 1000000000);
                }

                $row_classes = '';
                $row_style = '';
                if ($row['ratio'] === 'filter_grid') {
                  $grid_columns = isset($row['grid_columns']) ? absint($row['grid_columns']) : 3;
                  $grid_columns = max(2, min(10, $grid_columns));

                  $grid_gap = isset($row['grid_gap']) ? trim($row['grid_gap']) : '10px';
                  if (!preg_match('/^(?:0|(?:\d*\.?\d+)(?:px|em|rem|%|vw|vh|vmin|vmax|ch|ex))$/i', $grid_gap)) {
                    $grid_gap = '10px';
                  }

                  $row_classes = ' wcpt-filter-grid wcpt-filter-grid--columns-' . $grid_columns;
                  $row_style = '--wcpt-filter-grid-gap: ' . $grid_gap . ';';

                  if (wcpt_filter_grid_combobox_enabled($row)) {
                    foreach (array('left', 'center', 'right') as $grid_position) {
                      if (!empty($row['columns'][$grid_position]['template'])) {
                        $row['columns'][$grid_position]['template'] = wcpt_filter_grid_apply_combobox_template($row['columns'][$grid_position]['template'], $row);
                      }
                    }
                  }
                }

                $row_classes .= ' wcpt-' . $row['id'];
                if (!empty($row['html_class'])) {
                  $row_classes .= ' ' . $row['html_class'];
                }
                if (!empty($row['vertical_align']) && in_array($row['vertical_align'], array('top', 'middle', 'bottom', 'baseline'), true)) {
                  $row_classes .= ' wcpt-nav-row-valign-' . $row['vertical_align'];
                }

                $empty_row = true;

                ob_start(); // will feed $row_markup
                ?>
            <div
              class="wcpt-filter-row wcpt-ratio-<?php echo esc_attr($row['ratio']); ?><?php echo esc_attr($row_classes); ?> %maybe_hide%"
              <?php echo $row_style ? 'style="' . esc_attr($row_style) . '"' : ''; ?>>
              <?php
              foreach (array('left', 'center', 'right') as $position) {
                if (false !== strpos($row['columns_enabled'], $position)) {
                  echo '<div class="wcpt-filter-column wcpt-' . esc_attr($position) . '">';
                  if ($column_content = wcpt_parse_2($row['columns'][$position]['template'])) {
                    $empty_row = false;
                  }
                  echo $column_content;
                  echo '</div>';
                }
              }
              ?>
            </div>
            <?php
            $row_markup = ob_get_clean();

            if ($empty_row) {
              $row_markup = '';
            } else {
              $row_markup = str_replace('%maybe_hide%', '', $row_markup);
              wcpt_parse_style_2($row);
            }

            echo $row_markup;

              }
              do_action('wcpt_header_navgiation_close');
              echo '</div>'; // .wcpt-header
            
              // phone and tablet responsive nav (stays in main column)
              ?>
          <div class="wcpt-responsive-navigation"><?php
          if (empty($table_data['navigation']['phone'])) {
            $table_data['navigation']['phone'] = '';
          }
          $res_nav = wcpt_parse_2($table_data['navigation']['phone']);
          echo $res_nav;
          ?></div>
          <?php
          include(WCPT_PLUGIN_PATH . 'templates/modals.php');

          // Leave .wcpt-nav-main and .wcpt-navigation-wrapper open so the shortcode
          // can print the table/pagination inside the main column, then close them.
          $GLOBALS['wcpt_nav_columns_open'] = true;

          $mkp = ob_get_clean();
          $always_show = 'wcpt-always-show';
          if ($res_nav) {
            $always_show = '';
          }

          $mkp = str_replace('{{maybe-always}}', $always_show, $mkp);

          return $mkp;
}

/**
 * Close the nav column wrappers opened by wcpt_parse_navigation().
 */
function wcpt_close_navigation_columns()
{
  if (empty($GLOBALS['wcpt_nav_columns_open'])) {
    return;
  }
  echo '</div>'; // .wcpt-nav-main
  echo '</div>'; // .wcpt-navigation-wrapper
  $GLOBALS['wcpt_nav_columns_open'] = false;
}

// Header pagination prints {{wcpt_pagination}} while the nav is parsed, then this
// swaps in the real controls once the product loop knows the page size.
function wcpt_pagination_markup__header($markup)
{
  remove_filter('wcpt_markup', 'wcpt_pagination_markup__header', 100);
  $pagination = isset($GLOBALS['wcpt_pagination_markup']) && is_string($GLOBALS['wcpt_pagination_markup'])
    ? $GLOBALS['wcpt_pagination_markup']
    : '';

  return str_replace('{{wcpt_pagination}}', $pagination, $markup);
}

// Result counts are filled by the shortcode after navigation is stored, so a
// cached nav can keep these placeholders and page 2 can fill them without
// rebuilding the filter lists.
function wcpt_navigation_filter($navigation_header)
{
  $result_count_context = wcpt_get_result_count_context();

  $search = array(
    '[result-count-html-class]',
    '[displayed_results]',
    '[total_results]',
    '[first_result]',
    '[last_result]',
  );
  $replace = array(
    $result_count_context['html_class'],
    $result_count_context['displayed_results'],
    $result_count_context['total_results'],
    $result_count_context['first_result'],
    $result_count_context['last_result'],
  );

  return apply_filters('wcpt_navigation_output', str_replace($search, $replace, $navigation_header));

}

function wcpt_get_result_count_context()
{
  global $wcpt_products;

  $paged = $wcpt_products ? max(1, (int) $wcpt_products->get('paged')) : 1;
  $per_page = $wcpt_products ? (int) $wcpt_products->get('posts_per_page') : 0;
  $total = $wcpt_products ? (int) $wcpt_products->found_posts : 0;

  if ($total <= 0) {
    return apply_filters('wcpt_result_count_context', array(
      'html_class' => 'wcpt-no-results',
      'displayed_results' => 0,
      'total_results' => 0,
      'first_result' => 0,
      'last_result' => 0,
    ));
  }

  if ($per_page <= 0) {
    $first = 1;
    $last = $total;
  } else {
    $first = (($per_page * $paged) - $per_page) + 1;
    $last = min($total, $per_page * $paged);
  }

  $html_class = '';
  if ($total === 1) {
    $html_class = 'wcpt-single-result';
  } else if ($per_page <= 0 || $total <= $per_page) {
    $html_class = 'wcpt-single-page';
  }

  return apply_filters('wcpt_result_count_context', array(
    'html_class' => $html_class,
    'displayed_results' => max(0, $last - $first + 1),
    'total_results' => $total,
    'first_result' => $first,
    'last_result' => $last,
  ));
}

function wcpt_corner_options($args = array())
{
  $defaults = array('prepend' => '', 'append' => '');
  $args = shortcode_atts($defaults, $args);

  ?>
          <div class="wcpt-editor-corner-options">
            <?php echo $args['prepend']; ?>
            <i class="wcpt-editor-row-move-up wcpt-sortable-handle" wcpt-move-up title="Move up">
              <?php wcpt_icon('chevron-up'); ?>
            </i>
            <i class="wcpt-editor-row-move-down wcpt-sortable-handle" wcpt-move-down title="Move down">
              <?php wcpt_icon('chevron-down'); ?>
            </i>
            <i class="wcpt-editor-row-duplicate" wcpt-duplicate-row title="Duplicate">
              <?php wcpt_icon('copy'); ?>
            </i>
            <i class="wcpt-editor-row-remove" wcpt-remove-row title="Delete">
              <?php wcpt_icon('trash-2'); ?>
            </i>
            <?php echo $args['append']; ?>
          </div>
          <?php
}

function wcpt_get_cart_item_quantity($product_id)
{
  global $woocommerce;
  $in_cart = 0;

  if (is_object($woocommerce->cart)) {
    $contents = $woocommerce->cart->cart_contents;
    if ($contents) {
      foreach ($contents as $key => $details) {
        if ($details['product_id'] == $product_id) {
          $in_cart += $details['quantity'];
        }
      }
    }
  }

  return $in_cart;
}

add_action('wp_ajax_wcpt_get_terms', 'wcpt_get_terms_ajax');
function wcpt_get_terms_ajax()
{
  $term_taxonomy_id = !empty($_POST['limit_terms']) ? $_POST['limit_terms'] : false;
  $terms = wcpt_get_terms($_POST['taxonomy'], $term_taxonomy_id, false);

  $relabels = array();
  $timestamp = time();
  foreach ($terms as $term) {
    // code...
    $relabels[] = array(
      'term' => wp_specialchars_decode($term->name),
      'ttid' => $term->term_taxonomy_id,
      'label' => array(
        array(
          'id' => $timestamp++,
          'style' => array(),
          'elements' => array(
            array(
              'id' => $timestamp++,
              'style' => array(),
              'type' => 'text',
              'text' => '[term]',
            ),
          ),
        )
      ),
      'tooltip' => '',
      'link' => '',
      'target' => '_self',
      'id' => $timestamp++,
    );
  }

  wp_send_json($relabels);
}

// gets terms include children
function wcpt_get_terms($taxonomy, $terms = false, $hide_empty = false)
{
  // user has set terms
  if (!empty($terms)) {

    $args = array(
      'taxonomy' => $taxonomy,
      'hide_empty' => $hide_empty,
      'orderby' => 'menu_order',
      'fields' => 'ids',
    );

    $terms_string = gettype($terms) == 'string' ? $terms : implode(',', $terms);
    $terms_array = array_map('trim', explode(',', $terms_string));

    // slugs
    if (preg_match("/[a-z]/i", $terms_string)) {
      $args['slug'] = $terms_array;

      // term ids
    } else {
      $args['include'] = array_map('intval', $terms_array);

    }

    // get term ids
    $term_ids = get_terms($args);

    // include all child terms
    foreach ($term_ids as $term_id) {
      // get its children
      $child_terms = get_term_children($term_id, $taxonomy);
      // include if not already there
      if ($child_terms && !is_wp_error($child_terms)) {
        $term_ids = array_unique(array_merge($term_ids, $child_terms));
      }
    }

    global $sitepress;
    if (
      !empty($sitepress) &&
      $taxonomy == 'product_cat'
    ) {
      $filter_exists = remove_filter('terms_clauses', array($sitepress, 'terms_clauses'), 10);
    }

    // get correct order
    $terms = get_terms(
      array(
        'taxonomy' => $taxonomy,
        'hide_empty' => $hide_empty,
        'include' => $term_ids,
        // 'orderby' => 'parent',
        'orderby' => 'menu_order',
      )
    );

    if (
      !empty($sitepress) &&
      !empty($filter_exists) &&
      $taxonomy == 'product_cat'
    ) {
      add_filter('terms_clauses', array($sitepress, 'terms_clauses'), 10, 3);
    }

    // user didn't set terms, so get all
  } else {
    $terms = get_terms(
      array(
        'taxonomy' => $taxonomy,
        'hide_empty' => $hide_empty,
        'orderby' => 'menu_order',
      )
    );

  }

  return $terms;
}
// get product terms by hierarchy
function wcpt_get_product_terms_by_menu_order($product_id, $taxonomy)
{
  $terms = get_the_terms($product_id, $taxonomy);

  if ($terms && !is_wp_error($terms)) {
    // Create an array to store term objects with their hierarchy levels
    $term_hierarchy = array();

    foreach ($terms as $category) {
      $ancestors = get_ancestors($category->term_id, 'product_cat');
      $category->hierarchy_level = count($ancestors);
      $term_hierarchy[] = $category;
    }

    // Sort the category hierarchy array by hierarchy levels
    usort($term_hierarchy, function ($a, $b) {
      return $a->hierarchy_level - $b->hierarchy_level;
    });

    return $term_hierarchy;
  } else {
    return false;
  }
}

function wcpt_include_taxonomy_walker()
{
  if (!class_exists('WCPT_Taxonomy_Walker')) {
    class WCPT_Taxonomy_Walker extends Walker
    {

      var $db_fields = array('parent' => 'parent', 'id' => 'term_id');
      var $args;

      function __construct($args)
      {
        if (empty($args)) {
          $args = array();
        }

        if (empty($args['taxonomy'])) {
          $args['taxonomy'] = 'product_cat';
        }

        if (!$args['taxonomy_obj'] = get_taxonomy($args['taxonomy'])) {
          return false;
        }

        if (!empty($args['exclude'])) {
          $exclude_term_ids = array();
          foreach ($args['exclude'] as $term_name) {
            if ($term = get_term_by('name', $term_name, $args['taxonomy'])) {
              $exclude_term_ids[] = $term->term_id;
            }
          }
          $args['exclude'] = $exclude_term_ids;

        } else {
          $args['exclude'] = array();

        }

        if (empty($args['single'])) {
          $args['single'] = false;
        }

        if (empty($args['hide_empty'])) {
          $args['hide_empty'] = false;
        }

        if (!isset($args['pre_open_depth'])) {
          $args['pre_open_depth'] = 1;
        }

        if (!isset($args['option_class'])) {
          $args['option_class'] = 'wcpt-dropdown-option';
        }

        if (empty($args['redirect'])) {
          $args['redirect'] = false;
        }

        if (empty($args['category'])) {
          $args['category'] = false;
        }

        if (empty($args['_field_name'])) {
          $args['_field_name'] = $args['field_name'];
        }

        $this->args = $args;
      }

      public function walk($elements, $max_depth, ...$args)
      {
        $output = '';

        if ($max_depth < -1 || empty($elements)) {
          return $output;
        }

        $parent_field = $this->db_fields['parent'];

        if (-1 == $max_depth) {
          $empty_array = array();
          foreach ($elements as $e) {
            $this->display_element($e, $empty_array, 1, 0, $args, $output);
          }
          return $output;
        }

        /* wcpt modified begins */
        $term_ids = array();
        foreach ($elements as $e) {
          $term_ids[$e->term_id] = true;
        }

        $top_level_elements = array();
        $children_elements = array();
        foreach ($elements as $e) {
          if (
            empty($e->$parent_field) ||
            !isset($term_ids[$e->$parent_field])
          ) {
            $top_level_elements[] = $e;
          } else {
            $children_elements[$e->$parent_field][] = $e;
          }
        }
        /* wcpt modified ends */

        if (empty($top_level_elements)) {

          $first = array_slice($elements, 0, 1);
          $root = $first[0];

          $top_level_elements = array();
          $children_elements = array();
          foreach ($elements as $e) {
            if ($root->$parent_field == $e->$parent_field) {
              $top_level_elements[] = $e;
            } else {
              $children_elements[$e->$parent_field][] = $e;
            }
          }
        }

        foreach ($top_level_elements as $e) {
          $this->display_element($e, $children_elements, $max_depth, 0, $args, $output);
        }

        if (($max_depth == 0) && count($children_elements) > 0) {
          $empty_array = array();
          foreach ($children_elements as $orphans) {
            foreach ($orphans as $op) {
              $this->display_element($op, $empty_array, 1, 0, $args, $output);
            }
          }
        }

        return $output;
      }

      // One id=>parent query per taxonomy + exclude list, reused for every term.
      function get_parent_id_set()
      {
        static $cache = array();

        $taxonomy = $this->args['taxonomy'];
        $exclude_ids = array();

        if (!empty($this->args['exclude']) && is_array($this->args['exclude'])) {
          foreach ($this->args['exclude'] as $exclude_id) {
            $exclude_ids[] = (int) $exclude_id;
          }
          sort($exclude_ids, SORT_NUMERIC);
        }

        $cache_key = $taxonomy . "\n" . implode(',', $exclude_ids);

        if (isset($cache[$cache_key])) {
          return $cache[$cache_key];
        }

        $term_args = array(
          'taxonomy' => $taxonomy,
          'hide_empty' => false,
          'fields' => 'id=>parent',
          'orderby' => 'none',
          'update_term_meta_cache' => false,
        );

        if ($exclude_ids) {
          $term_args['exclude'] = $exclude_ids;
        }

        $id_to_parent = get_terms($term_args);
        $parent_ids = array();

        if (!is_wp_error($id_to_parent) && is_array($id_to_parent)) {
          foreach ($id_to_parent as $parent_id) {
            $parent_id = (int) $parent_id;
            if ($parent_id) {
              $parent_ids[$parent_id] = true;
            }
          }
        }

        $cache[$cache_key] = $parent_ids;

        return $parent_ids;
      }

      function start_el(&$output, $category, $depth = 0, $args = array(), $id = 0)
      {
        // Keep each top-level term + its descendants as one unit so multi-column
        // CSS grids stay aligned when hierarchy accordions open/close.
        if ((int) $depth === 0) {
          $output .= '<div class="wcpt-nav-filter-option-branch">';
        }

        $category = (object) $category;
        $parent_ids = $this->get_parent_id_set();
        $has_children = isset($parent_ids[(int) $category->term_id]);
        $child_checked = false;
        if (
          $has_children &&
          !empty($_GET[$this->args['_field_name']]) &&
          count(array_intersect(get_term_children($category->term_id, $this->args['taxonomy']), $_GET[$this->args['_field_name']]))
        ) {
          $child_checked = true;
        }

        $checked = false;
        if (
          !empty($_GET[$this->args['_field_name']]) &&
          in_array($category->term_taxonomy_id, $_GET[$this->args['_field_name']])
        ) {
          $checked = true;
          // use filter in query
          $filter_info = array(
            'filter' => ($this->args['taxonomy'] == 'product_cat') ? 'category' : 'taxonomy',
            'taxonomy' => $this->args['taxonomy'],
            'values' => array($category->term_taxonomy_id),
            'operator' => !empty($this->args['operator']) ? $this->args['operator'] : 'IN',
            'clear_label' => $this->args['taxonomy_obj']->labels->singular_name,
          );

          if (!empty($category->clear_label)) {
            $filter_info['clear_labels_2'] = array(
              $category->value => str_replace(
                array('[option]', '[filter]'),
                array($category->name, $this->args['taxonomy_obj']->labels->singular_name),
                $category->clear_label
              ),
            );
          } else {
            $filter_info['clear_labels_2'] = array(
              $category->value => $this->args['taxonomy_obj']->labels->singular_name . ' : ' . $category->name,
            );
          }

          wcpt_update_user_filters($filter_info, $this->args['single']);
        }

        ob_start();

        if ($this->args['redirect']) {

          if ($this->args['category'] == $category->slug):
            ?>
                    <div
                      class="wcpt-dropdown-option wcpt-current-term <?php echo $this->args['option_class'] ?> <?php echo $has_children ? 'wcpt-filter-hierarchy-accordion' : ''; ?> <?php echo ($checked || $child_checked) ? 'wcpt-filter-hierarchy-accordion--open' : ''; ?> <?php echo $this->args['pre_open_depth'] > $depth ? 'wcpt-filter-hierarchy-accordion--open' : ''; ?>"
                      data-wcpt-value="<?php echo $category->term_taxonomy_id; ?>"
                      data-wcpt-open="<?php echo $this->args['pre_open_depth']; ?>" data-wcpt-depth="<?php echo $depth; ?>">
                      <label class="<?php echo $checked ? 'wcpt-active' : ''; ?>"
                        data-wcpt-value="<?php echo $category->term_taxonomy_id; ?>"
                        data-wcpt-slug="<?php echo $category->slug; ?>">
                        <?php echo $category->label; ?>
                        <?php echo $has_children ? wcpt_icon('chevron-down', 'wcpt-filter-hierarchy-accordion__trigger') : ''; ?>
                      </label>
                    </div>
                  <?php else: ?>
                    <div
                      class="wcpt-nav-redirect-option <?php echo $this->args['option_class'] ?> <?php echo $has_children ? 'wcpt-filter-hierarchy-accordion' : ''; ?> <?php echo ($checked || $child_checked) ? 'wcpt-filter-hierarchy-accordion--open' : ''; ?> <?php echo $this->args['pre_open_depth'] > $depth ? 'wcpt-filter-hierarchy-accordion--open' : ''; ?>"
                      data-wcpt-value="<?php echo $category->term_taxonomy_id; ?>"
                      data-wcpt-open="<?php echo $this->args['pre_open_depth']; ?>" data-wcpt-depth="<?php echo $depth; ?>">
                      <label class="<?php echo $checked ? 'wcpt-active' : ''; ?>"
                        data-wcpt-value="<?php echo $category->term_taxonomy_id; ?>"
                        data-wcpt-slug="<?php echo $category->slug; ?>">
                        <a href="<?php
                        if (defined('WCPT_PRO')) {
                          echo strtok(get_term_link($category->term_taxonomy_id), '?') . wcpt_get_archive_query_string('category', $category->term_taxonomy_id);
                        } else {
                          echo get_term_link($category->term_taxonomy_id);
                        }
                        ?>" class="wcpt-nav-redirect-link">
                          <?php echo $category->label; ?>
                        </a>
                        <?php echo $has_children ? wcpt_icon('chevron-down', 'wcpt-filter-hierarchy-accordion__trigger') : ''; ?>
                      </label>
                    </div>
                    <?php
          endif;
        } else {
          ?>
                  <div
                    class="<?php echo $this->args['option_class'] ?> <?php echo $has_children ? 'wcpt-filter-hierarchy-accordion' : ''; ?> <?php echo ($checked || $child_checked) ? 'wcpt-filter-hierarchy-accordion--open' : ''; ?> <?php echo $this->args['pre_open_depth'] > $depth ? 'wcpt-filter-hierarchy-accordion--open' : ''; ?>"
                    data-wcpt-value="<?php echo $category->term_taxonomy_id; ?>"
                    data-wcpt-open="<?php echo $this->args['pre_open_depth']; ?>" data-wcpt-depth="<?php echo $depth; ?>">
                    <label class="<?php echo $checked ? 'wcpt-active' : ''; ?>"
                      data-wcpt-value="<?php echo $category->term_taxonomy_id; ?>"
                      data-wcpt-slug="<?php echo $category->slug; ?>"><input
                        class="<?php echo $has_children ? 'wcpt-hr-parent-term' : ''; ?>"
                        type="<?php echo $this->args['single'] ? 'radio' : 'checkbox'; ?>"
                        name="<?php echo $this->args['field_name'] ?>[]" value="<?php echo $category->term_taxonomy_id; ?>" <?php echo $checked ? ' checked="checked" ' : ''; ?> /><span>
                        <?php echo $category->label; ?>
                      </span>
                      <?php echo $has_children ? wcpt_icon('chevron-down', 'wcpt-filter-hierarchy-accordion__trigger') : ''; ?>
                    </label>
                  </div>
                  <?php
        }

        $output .= ob_get_clean();
      }

      function end_el(&$output, $object, $depth = 0, $args = array())
      {
        if ((int) $depth === 0) {
          $output .= '</div>'; // .wcpt-nav-filter-option-branch
        }
      }

      function start_lvl(&$output, $depth = 0, $args = array())
      {
        $output .= '<div class="wcpt-hr-child-terms-wrapper wcpt-dropdown-sub-menu wcpt-filter-hierarchy-accordion__content">';
      }

      function end_lvl(&$output, $depth = 0, $args = array())
      {
        $output .= '</div>';
      }
    }
  }
}

// decides whether orderby: relevance should be force applied
function wcpt_maybe_apply_sortby_relevance()
{
  $table_data = wcpt_get_table_data();
  $table_id = $table_data['id'];
  $sc_attrs =& $table_data['query']['sc_attrs'];

  if (
    !empty($_GET['s']) &&
    !empty($sc_attrs['_archive'])
  ) {
    return true;
  }

  $local_seach = false;
  foreach ($_GET as $key => $val) {
    if (
      strpos($key, $table_id . '_search') !== false &&
      $val
    ) {
      $local_seach = true;
    }
  }

  if (
    !empty($_GET[$table_id . '_orderby']) &&
    $_GET[$table_id . '_orderby'] == 'relevance' &&
    $local_seach
  ) {
    return true;
  }

  return false;
}

// search
require_once(WCPT_PLUGIN_PATH . 'search.php');

// WCPT PRO buttons, covers and markers
function wcpt_elm_type_list($element_types, $heading = false)
{

  if (defined('WCPT_PRO')) {
    // sort($element_types);

  } else {
    $pro_elements = array();
    $lite_elements = array();

    foreach ($element_types as $item) {
      if (strpos($item, '[pro]') !== false) {
        $pro_elements[] = $item;
      } else {
        $lite_elements[] = $item;
      }
    }

    // sort($lite_elements);
    // sort($pro_elements);

    $element_types = array_merge($lite_elements, array('_divider'), $pro_elements);
  }

  if ($heading) {
    ?>
            <span class="wcpt-block-editor-element-type-heading">
              <?php echo $heading; ?>
            </span>
            <?php
  }

  ?>
          <div class="wcpt-block-editor-element-type-list">
            <div class="wcpt-block-editor-element-type-list__search">
              <input type="text" class="wcpt-block-editor-element-type-list__search__input"
                placeholder="Search for element">
              <?php echo wcpt_icon('search', 'wcpt-block-editor-element-type-list__search__icon'); ?>
            </div>
            <?php
            ob_start();
            wcpt_pro_badge();
            $pro_badge = ob_get_clean();

            foreach ($element_types as $element_type) {

              if (
                $element_type == 'Availability Filter [pro]' &&
                get_option('woocommerce_hide_out_of_stock_items', 'no') == 'yes'
              ) {
                continue;
              }

              if (!$element_type) {
                echo '<div class="wcpt-clear"></div>';

              } else if ($element_type == '_divider') {
                echo '<hr class="wcpt-block-editor-element-type-_divider" />';

              } else {

                $slug = strtolower(
                  str_replace(
                    array('  ', ' / ', ' ', '/'), // replace spaces and slashes with underscores
                    '_',
                    trim( // trim the string
                      str_replace(
                        array('[pro]', '(3rd party)', '(addon)'), // remove [pro], (3rd party), and [addon]
                        '',
                        $element_type
                      )
                    )
                  )
                );

                if ($pro_badge && (false !== strpos($element_type, '[pro]'))) {
                  $lock = 'wcpt-pro-lock wcpt-disabled';
                  $element_type = str_replace(' [pro]', '', $element_type);
                  $_pro_badge = ' ' . $pro_badge;

                } else {
                  $lock = '';
                  $_pro_badge = '';
                }

                $label = str_replace(' [pro]', '', $element_type);
                if (false !== strpos($label, "__")) {
                  $label = substr($label, 0, strpos($label, "__"));
                }

                ?>
                  <span class="wcpt-block-editor-element-type <?php echo $lock; ?>" data-elm="<?php echo $slug; ?>">
                  <?php echo $label . $_pro_badge; ?>
                  </span>
                <?php
              }

            }
            ?>
          </div>
          <?php
}

function wcpt_how_to_use_link($link)
{
  ?>
          <a href="<?php echo $link; ?>" target="_blank" class="wcpt-how-to-use">
            <?php wcpt_icon('file-text'); ?>
            <span>How to use</span>
          </a>
          <?php
}

// add the import export markup
add_action('admin_footer', 'wcpt_insert_import_export_markup');
function wcpt_insert_import_export_markup()
{
  $arr = explode('/', $_SERVER['PHP_SELF']);
  $page = end($arr);

  if (
    $page !== 'edit.php' ||
    !empty($_GET['page']) ||
    (
      empty($_GET['post_type']) ||
      $_GET['post_type'] !== 'wc_product_table'
    )
  ) {
    return;
  }
  $wcpt_import_export_button_label_append = 'tables';
  $wcpt_import_export_button_context = 'tables';
  require_once('editor/settings-partials/import-export.php');
  ?>
          <style>
            .wcpt-import-export-wrapper {
              display: none;
            }
          </style>

          <script>
            (function ($) {
              $('.wcpt-import-export-wrapper').appendTo('#wpbody-content').show();
            })(jQuery)
          </script>
          <?php
}

// checks if template is empty
function wcpt_is_template_empty($tpl)
{
  if (empty($tpl)) {
    return true;
  }

  if (in_array(gettype($tpl), array('string', 'number'))) {
    return false;
  }

  $has_content = false;
  foreach ($tpl as $row) {
    if (
      !empty($row['elements']) &&
      count($row['elements'])
    ) {
      $has_content = true;
    }
  }

  return !$has_content;
}

// list image sizes
function wcpt_get_all_image_sizes()
{
  global $_wp_additional_image_sizes;

  $default_image_sizes = get_intermediate_image_sizes();

  $image_sizes = array();

  foreach ($default_image_sizes as $size) {
    $image_sizes[$size] = array(
      'width' => intval(get_option("{$size}_size_w")),
      'height' => intval(get_option("{$size}_size_h")),
      'crop' => get_option("{$size}_crop") ? get_option("{$size}_crop") : false,
    );
  }

  if (isset($_wp_additional_image_sizes) && count($_wp_additional_image_sizes)) {
    $image_sizes = array_merge($image_sizes, $_wp_additional_image_sizes);
  }

  return $image_sizes;
}

// WooCommerce Product Search compatibility
add_filter('wcpt_query_args', 'wcpt_compatibility__woocommerce_product_search', 10, 1);
function wcpt_compatibility__woocommerce_product_search($args)
{
  if (class_exists('WooCommerce_Product_Search_Service')) {
    remove_filter('pre_get_posts', 'WooCommerce_Product_Search_Service::wps_pre_get_posts', 10);
  }

  return $args;
}

function wcpt_price_decimal($price)
{
  $unformatted_price = $price;
  $negative = $price < 0;
  $price = apply_filters('raw_woocommerce_price', floatval($negative ? $price * -1 : $price));
  $price = apply_filters(
    'formatted_woocommerce_price',
    number_format(
      $price,
      wc_get_price_decimals(),
      wc_get_price_decimal_separator(),
      wc_get_price_thousand_separator()
    ),
    $price,
    wc_get_price_decimals(),
    wc_get_price_decimal_separator(),
    wc_get_price_thousand_separator()
  );

  if (apply_filters('woocommerce_price_trim_zeros', false) && wc_get_price_decimals() > 0) {
    $price = wc_trim_zeros($price);
  }

  return $price;
}

/**
 * Replace min/max price placeholders in navigation markup
 *
 * @param string $nav Navigation markup
 * @return string Updated navigation markup
 */
add_filter('wcpt_navigation', 'wcpt_replace_min_max_price');
function wcpt_replace_min_max_price($nav)
{
  $price_range = wcpt_get_min_max_price();

  // Replace placeholders with actual min/max values
  $replacements = array(
    '%min-price%' => $price_range['min'],
    '%max-price%' => $price_range['max']
  );

  remove_filter('wcpt_navigation', 'wcpt_replace_min_max_price');
  return strtr($nav, $replacements);
}

/**
 * Get minimum and maximum product prices from the WooCommerce lookup table.
 *
 * @param int[] $post_ids Optional product IDs to restrict the range to.
 * @return array{min: float, max: float}
 */
function wcpt_get_min_max_price($post_ids = [])
{
  static $cache = array();
  global $wpdb;

  $cache_key = 'all';
  if (!empty($post_ids)) {
    $ids_for_key = $post_ids;
    sort($ids_for_key);
    $cache_key = md5(implode(',', $ids_for_key));
  }

  if (isset($cache[$cache_key])) {
    return $cache[$cache_key];
  }

  $where = '';
  if (!empty($post_ids)) {
    $post_ids_sql = implode(',', array_map('absint', $post_ids));
    $where = " WHERE product_id IN (" . $post_ids_sql . ")";
  }

  $result = $wpdb->get_row("
    SELECT MIN(min_price) as min_val,
           MAX(max_price) as max_val
    FROM {$wpdb->wc_product_meta_lookup}
    {$where}
  ");

  $min = ($result && $result->min_val !== null) ? (float) $result->min_val : 0;
  $max = ($result && $result->max_val !== null) ? (float) $result->max_val : 0;

  $range = array(
    'min' => $min,
    'max' => $max,
  );

  $cache[$cache_key] = $range;
  return $range;
}

/**
 * Get minimum and maximum values for a custom field across all posts
 *
 * @param string $custom_field The meta key to get min/max values for
 * @return array Array with 'min' and 'max' numeric values
 */
function wcpt_get_post_meta_min_max($custom_field, $post_ids = [])
{
  static $cache = array();
  global $wpdb;

  // Build cache key based on custom field and post IDs
  $cache_key = $custom_field;
  if (!empty($post_ids)) {
    // Sorting array to ensure consistent key regardless of order
    $ids_for_key = $post_ids;
    sort($ids_for_key);
    $cache_key .= ':' . md5(implode(',', $ids_for_key));
  }

  if (isset($cache[$cache_key])) {
    return $cache[$cache_key];
  }

  $post_id_query = '';
  if (!empty($post_ids)) {
    $post_ids_sql = implode(',', array_map('intval', $post_ids));
    $post_id_query = " AND post_id IN (" . $post_ids_sql . ")";
  }

  // Get all values for this meta key, ordered numerically
  $query = $wpdb->prepare("
    SELECT MIN(CAST(meta_value AS DECIMAL(10,2))) as min_val,
           MAX(CAST(meta_value AS DECIMAL(10,2))) as max_val
    FROM $wpdb->postmeta 
    WHERE meta_key = %s
    AND meta_value REGEXP '^-?[0-9]'
    $post_id_query
  ", $custom_field);

  $result = $wpdb->get_row($query);

  // Default to 0 if no values found
  $min = $result ? (float) $result->min_val : 0;
  $max = $result ? (float) $result->max_val : 0;

  $range = array(
    'min' => $min,
    'max' => $max
  );

  $cache[$cache_key] = $range;
  return $range;
}

function wcpt_get_translation($mixed)
{
  if (FALSE === strpos($mixed, ":")) {
    return $mixed;
  }

  $chopped = array_map('trim', explode("|", $mixed));

  foreach ($chopped as $translation_info) {
    $translation_info_chopped = array_map('trim', explode(":", $translation_info));
    if ('default' == strtolower($translation_info_chopped[0])) {
      $default = $translation_info_chopped[1];
    }

    if (strtolower(get_locale()) == strtolower($translation_info_chopped[0])) {
      $translation = $translation_info_chopped[1];
      break;
    }
  }

  if (empty($translation)) {
    if ($default) {
      $translation = $default;
    } else {
      $translation = '';
    }
  }

  return $translation;
}

add_filter('wcpt_element', 'wcpt_content__max_width', 10, 1);
function wcpt_content__max_width($elm)
{
  if (in_array($elm['type'], array('content', 'excerpt', 'variation_content'))) {
    if (
      empty($elm['style']) ||
      empty($elm['style']['[id]']) ||
      (
        empty($elm['style']['[id]']['width']) &&
        empty($elm['style']['[id]']['max-width'])
      )
    ) {
      if (empty($elm['html_class'])) {
        $elm['html_class'] = '';
      }
      $elm['html_class'] .= " wcpt-content--max-width ";
    }
  }

  return $elm;
}

// salient qty width fix
// Assign through $GLOBALS. WP-CLI loads WordPress from inside a method, so a
// file-scope assignment never becomes a global and in_array() then receives null.
$GLOBALS['wcpt_salient_fixed_qty_ids'] = array();
add_filter('wcpt_element_markup', 'wcpt_salient_qty_width_fix', 100, 2);
function wcpt_salient_qty_width_fix($markup, $element)
{
  if (!is_array($GLOBALS['wcpt_salient_fixed_qty_ids'] ?? null)) {
    $GLOBALS['wcpt_salient_fixed_qty_ids'] = array();
  }

  if (
    !empty($element) &&
    !empty($element['type']) &&
    $element['type'] === 'quantity' &&
    !in_array($element['id'], $GLOBALS['wcpt_salient_fixed_qty_ids'])
  ) {
    $theme = wp_get_theme();
    if ('Salient' == $theme->name || 'Salient' == $theme->parent_theme) {
      if ( // force width
        !empty($element['style']) &&
        !empty($element['style']['[id].wcpt-display-type-input']) &&
        !empty($element['style']['[id].wcpt-display-type-input']['width'])
      ) {
        if (is_numeric($element['style']['[id].wcpt-display-type-input']['width'])) {
          $width = $element['style']['[id].wcpt-display-type-input']['width'] . 'px';
        } else {
          $width = $element['style']['[id].wcpt-display-type-input']['width'];
        }

        $markup .= ' <style> .woocommerce .wcpt-table .wcpt-' . $element['id'] . ' {width: ' . $width . ' !important; } </style>';
      } else { // default width
        $markup .= ' <style> .woocommerce .wcpt-table .wcpt-' . $element['id'] . ' {width: 50px !important; } </style>';
      }
      $GLOBALS['wcpt_salient_fixed_qty_ids'][] = $element['id'];
    }
  }

  return $markup;
}


// content and excerpt template filter hooks

// -- remove [product_table] shortcode
add_filter('wcpt_content', 'wcpt_remove_product_table_shortcode');
add_filter('wcpt_excerpt', 'wcpt_remove_product_table_shortcode');

// -- excerpt only - do media & other shortcodes
add_filter('wcpt_excerpt', 'wcpt_do_inner_shortcode', 100, 1);
function wcpt_do_inner_shortcode($excerpt)
{
  global $wp_embed;
  return do_shortcode($wp_embed->autoembed($wp_embed->run_shortcode(wpautop($excerpt))));
}

function wcpt_truncate_string($text, $limit)
{
  if (str_word_count($text, 0) > $limit) {
    $words = str_word_count($text, 2);
    $pos = array_keys($words);
    $text = substr($text, 0, $pos[$limit]);
  }
  return $text;
}

// use default search
add_filter('wcpt_shortcode_attributes', 'wcpt_shortcode_attributes__use_default_search');
function wcpt_shortcode_attributes__use_default_search($atts)
{
  if (!empty($atts['use_default_search'])) {
    add_filter('wcpt_search_args', 'wcpt_search_args__use_default_search');
  } else {
    remove_filter('wcpt_search_args', 'wcpt_search_args__use_default_search');
  }

  return $atts;
}

function wcpt_search_args__use_default_search($args)
{
  $args['use_default_search'] = true;
  return $args;
}

// LiteSpeed Cache compatbility fix
// force js > wcpt_cart to run on every page load
add_action('wp_enqueue_scripts', 'wcpt_lightspeed_cache_compatibility_fix', 1000);
function wcpt_lightspeed_cache_compatibility_fix()
{
  if (class_exists('LiteSpeed\Core')) {
    wp_add_inline_script('wcpt', "wcpt_params.initially_empty_cart = false;", 'after');
  }
}

// Jupiter theme v ~ 6.8 compatibility
// stop regenerating images each time Select Variation is called  
add_action('wcpt_before_loop', 'wcpt_jupiter_remove_image_regen_handler');
function wcpt_jupiter_remove_image_regen_handler()
{
  if (has_filter('image_downsize', 'gambit_otf_regen_thumbs_media_downsize')) {
    remove_filter('image_downsize', 'gambit_otf_regen_thumbs_media_downsize', 10, 3);
    add_filter('wcpt_container_close', 'wcpt_jupiter_reattach_image_regen_handler');
  }
}

function wcpt_jupiter_reattach_image_regen_handler()
{
  add_filter('image_downsize', 'gambit_otf_regen_thumbs_media_downsize', 10, 3);
}

// genral placeholders
// -- print options
function wcpt_general_placeholders__print_placeholders($destination = false)
{
  ob_start();
  ?>
          <small style="cursor: default;">
            <strong>Available placeholders:</strong>
            <?php wcpt_pro_badge(); ?><br>
            <div class="<?php wcpt_pro_cover(); ?>">
              [product_id]: Product ID<br>
              <!-- [parent_id]: parent ID in case of variation, else product ID<br> -->
              <!-- [variation_id]: variation ID in case of variation, else empty<br> -->
              [product_url]: Product url (no trailing slash "/")<br>
              <!-- [parent_url]: Parent url in case of variation, else product url<br> -->
              [custom_field: <em>name</em>]: Replace <em>name</em> with custom field name<br>
              [attribute: <em>slug</em>]: Replace <em>slug</em> with attribute slug<br>
              [product_slug]: Product slug, eg: red-shoes-02<br>
              <!-- [parent_slug]: parent slug if variation, else product slug<br> -->
              [product_sku]: Product SKU<br>
              <!-- [parent_sku]: parent SKU if variation, else product SKU<br> -->
              [product_name]: Product name<br>
              <!-- [parent_name]: parent name in case of variation, else product name<br> -->
              [product_menu_order]: Product menu order<br>
              <!-- [parent_menu_order]: parent menu order in case of variation, else product menu order<br> -->
              [site_url]: Site URL (no trailing slash "/")<br>
              [page_url]: Current page URL (no trailing slash "/")<br>
            </div>
          </small>
          <?php

          $mkp = ob_get_clean();

          if ($destination == 'shortcode') {
            $mkp = str_replace(array('[', ']'), array('%', '%'), $mkp);
          }

          echo $mkp;
}

// -- parse
function wcpt_general_placeholders__parse($str, $source = false)
{
  if (function_exists('wcpt_general_placeholders__parse__pro')) {
    return wcpt_general_placeholders__parse__pro($str, $source);
  } else {
    return $str;
  }
}

// iterate over arr and refresh all ids
function wcpt_new_ids(&$arr, $fresh = true)
{
  if ($fresh) {
    // Reset seed for a fresh walk; subsequent nested calls keep incrementing.
    $GLOBALS['wcpt_unique_id'] = time() + rand(0, 100000);
  }
  foreach ($arr as $key => &$val) {
    if ($key === 'id') {
      $val = wcpt_unique_id();
    } else if (gettype($val) == 'array') {
      wcpt_new_ids($val, false);
    }
  }

  return $arr;
}

/**
 * Next unique element id for the current PHP request.
 */
function wcpt_unique_id()
{
  if (empty($GLOBALS['wcpt_unique_id'])) {
    $GLOBALS['wcpt_unique_id'] = (int) (microtime(true) * 1000) + rand(0, 999);
  }

  return ++$GLOBALS['wcpt_unique_id'];
}

// editor layout-ready notice (blank tables and presets)
if (file_exists(WCPT_PLUGIN_PATH . 'editor/table-ready-message.php')) {
  require_once(WCPT_PLUGIN_PATH . 'editor/table-ready-message.php');
}

// presets
if (file_exists(WCPT_PLUGIN_PATH . 'presets/presets.php')) {
  require_once(WCPT_PLUGIN_PATH . 'presets/presets.php');
}

// demos
if (file_exists(WCPT_PLUGIN_PATH . 'demos/demos.php')) {
  require_once(WCPT_PLUGIN_PATH . 'demos/demo.php');
}

// skip default relabels
function wcpt_is_default_relabel($rule)
{
  if (
    !$rule['label'][0]['elements'] ||
    (
      count($rule['label'][0]['elements']) == 1 &&
      !empty($rule['label'][0]['elements'][0]['text']) &&
      $rule['label'][0]['elements'][0]['text'] == "[term]"
    )
  ) {
    return true;
  }
}

// replace < and > with htmlentities
function wcpt_esc_tag($text)
{
  $text = str_replace(array('<', '>'), array('&lt;', '&gt;'), (string) $text);

  return wcpt_expand_owner_shortcodes($text);
}

/**
 * Escape a navigation label that may contain [wcpt_translate].
 *
 * Expand the shortcode before escaping. esc_html() first would turn the
 * shortcode's quotes into &quot;, and the parser would then stop at the
 * first space.
 */
function wcpt_esc_label($label)
{
  return esc_html(wcpt_expand_owner_shortcodes($label));
}

/**
 * Encode square brackets so do_shortcode() cannot treat visitor text as a
 * shortcode. Run this after esc_html(), esc_attr(), or wp_kses().
 *
 * &#91; is not safe here: the product_table shortcode's own output is
 * returned into an outer do_shortcode(), and WordPress then turns &#91;
 * back into [. &#091; is the form WordPress itself uses to keep a bracket
 * from being parsed, and the browser still displays it as [.
 */
function wcpt_neutralize_shortcode_brackets($text)
{
  return str_replace(array('[', ']'), array('&#091;', '&#093;'), (string) $text);
}

function wcpt_esc_visitor_text($text)
{
  return wcpt_neutralize_shortcode_brackets(esc_html((string) $text));
}

function wcpt_esc_visitor_attr($text)
{
  return wcpt_neutralize_shortcode_brackets(esc_attr((string) $text));
}

/**
 * A visitor-supplied number (price, range). Anything that is not a finite
 * number becomes an empty string, so it cannot be parsed as a shortcode.
 */
function wcpt_visitor_number($value)
{
  if (!is_scalar($value)) {
    return '';
  }

  $value = trim((string) $value);

  if ($value === '' || !is_numeric($value)) {
    return '';
  }

  $number = (float) $value;

  if (!is_finite($number)) {
    return '';
  }

  if (floor($number) == $number && abs($number) < 1e15) {
    return sprintf('%.0F', $number);
  }

  return rtrim(rtrim(sprintf('%.10F', $number), '0'), '.');
}

/**
 * Admin range bounds. Numeric bounds are printed as plain numbers; other
 * admin text is attribute-escaped and still allowed to contain shortcodes.
 */
function wcpt_esc_range_bound($value)
{
  if (is_numeric($value)) {
    return esc_attr(wcpt_visitor_number($value));
  }

  return esc_attr((string) $value);
}

/**
 * A visitor-supplied date for input type="date". Only Y-m-d is returned.
 */
function wcpt_visitor_date($value)
{
  if (!is_string($value)) {
    return '';
  }

  $value = trim($value);
  $date = DateTime::createFromFormat('!Y-m-d', $value);

  if (!$date || $date->format('Y-m-d') !== $value) {
    return '';
  }

  return $value;
}

/**
 * Navigation labels written by the shop owner may contain [wcpt_translate].
 * Labels built from the request must not be passed through do_shortcode().
 */
function wcpt_esc_nav_label($label, $from_request = false)
{
  if ($from_request) {
    return wcpt_esc_visitor_text($label);
  }

  return wcpt_esc_label($label);
}

// print icon select dropdown
function wcpt_print_icon_dopdown($model_key = 'name', $options = [])
{
  ?>
          <select class="wcpt-select-icon" wcpt-model-key="<?php echo $model_key ?>" style="width: 100%;">
            <?php
            $path = WCPT_PLUGIN_PATH . 'assets/feather';
            $icons = array_diff(scandir($path), array('..', '.', '.DS_Store'));
            echo '<option value="">No icon selected</option>';
            foreach ($icons as $icon) {
              if ($icon) {
                $icon_name = substr($icon, 0, -4);
                if (!empty($options) && !in_array($icon_name, $options))
                  continue;
                echo '<option value="' . $icon_name . '">' . str_replace('-', ' ', ucfirst($icon_name)) . '</option>';
              }
            }
            ?>
          </select>
          <?php
}

// module permission
// Assign through $GLOBALS. WP-CLI loads WordPress from inside a method, so a
// file-scope assignment never becomes a global and foreach() then receives null.
$GLOBALS['wcpt_disabled_modules'] = array();

// -- collect disabled modules
add_action('wcpt_before_product_table_is_processed', 'wcpt_collect_disabled_modules');
function wcpt_collect_disabled_modules()
{
  global $wcpt_disabled_modules;
  $disabled = apply_filters('wcpt_disabled_modules', array());
  $wcpt_disabled_modules = is_array($disabled) ? $disabled : array();
}

// -- check if module is permitted or not
function wcpt_module_is_disabled($module)
{
  global $wcpt_disabled_modules;

  if (!is_array($wcpt_disabled_modules)) {
    $wcpt_disabled_modules = array();
  }

  foreach ($wcpt_disabled_modules as $key => $val) {
    if (!empty($val['module']) && $val['module'] == $module) {
      return true;
    }
  }

  return false;
}

// check if a plugin is active
function wcpt_is_plugin_active($plugin)
{
  return in_array($plugin, (array) get_option('active_plugins', array()));
}

// HPOS compatibility
add_action('before_woocommerce_init', function () {
  if (class_exists(\Automattic\WooCommerce\Utilities\FeaturesUtil::class)) {
    \Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility('custom_order_tables', __FILE__, true);
  }
});

// get the current loop product index relative to total products
function wcpt_get_current_product_index()
{
  global $wcpt_products;

  if (!$wcpt_products) {
    return false;
  }

  if ($wcpt_products->get('posts_per_page') == -1) {
    $index = $wcpt_products->current_post;
  } else {
    $index = $wcpt_products->current_post + ($wcpt_products->get('posts_per_page') * ($wcpt_products->get('paged') - 1));
  }

  return $index;
}

require("query_editor_v2/query_editor_v2.php");

// add encrypted params attribute to container
function wcpt_encrypt($data)
{
  // Check for the availability of required OpenSSL functions
  if (!function_exists('openssl_cipher_iv_length') || !function_exists('openssl_encrypt')) {
    return false; // OpenSSL functions are not available
  }

  // Compress data if gzencode function exists
  $data = function_exists('gzencode') ? gzencode($data) : $data;

  // Generate an initialization vector (IV) for AES-256 encryption
  $ivLength = openssl_cipher_iv_length('aes-256-cbc');
  $iv = openssl_random_pseudo_bytes($ivLength);

  // Encrypt the data using AES-256-CBC algorithm
  $encryptedData = openssl_encrypt($data, 'aes-256-cbc', wp_salt('auth'), 0, $iv);

  // Return the base64 encoded encrypted data along with IV
  return base64_encode($encryptedData . '::' . $iv);
}

function wcpt_decrypt($data)
{
  // Check for the availability of the OpenSSL decrypt function
  if (!function_exists('openssl_decrypt')) {
    return false; // OpenSSL function is not available
  }

  // Decode the base64 encoded data and split it into encrypted data and IV
  $parts = explode('::', base64_decode($data), 2);
  if (count($parts) !== 2) {
    return false; // Data format is incorrect
  }
  list($encryptedData, $iv) = $parts;

  // Decompress data if gzdecode function exists
  $decryptedData = openssl_decrypt($encryptedData, 'aes-256-cbc', wp_salt('auth'), 0, $iv);
  return function_exists('gzdecode') ? gzdecode($decryptedData) : $decryptedData;
}

// simulate get_products() from the product table class to get the same table based results from outside it
function wcpt_simulate_get_products($table_id, $query_args, $user_filters)
{
  $table_data = $GLOBALS['wcpt_table_data'] = wcpt_get_table_data($table_id, "view");
  $GLOBALS['wcpt_user_filters'] = $user_filters;

  if (
    !empty($query_args['p']) &&
    !empty($table_data['query']['sc_attrs']['ids'])
  ) {
    $query_args['post__in'] = array_map('trim', explode(',', $table_data['query']['sc_attrs']['ids']));
    unset($query_args['p']);
  }

  if (empty($query_args['orderby'])) {
    $query_args['orderby'] = 'title';
  }
  if (empty($query_args['order'])) {
    $query_args['order'] = 'ASC';
  }

  $wc_ordering_args = WC()->query->get_catalog_ordering_args($query_args['orderby'], $query_args['order']);
  $query_args['orderby'] = $wc_ordering_args['orderby'];
  $query_args['order'] = $wc_ordering_args['order'];

  $query_args = apply_filters('wcpt_query_args', $query_args);

  if (!empty($table_data['query']['sc_attrs']['_return_query_args'])) {
    return $query_args;
  }

  $GLOBALS['wcpt_query_args'] = $query_args;

  $products = apply_filters('wcpt_pre_get_products', null, $query_args);

  if (!($products instanceof WP_Query)) {
    $products = new WP_Query($query_args);
  }

  WC()->query->remove_ordering_args();

  $products = apply_filters('wcpt_products', $products);

  unset($GLOBALS['wcpt_table_data']);

  return $products;
}

// reduce query vars to relevant ones
function wcpt_cull_query_vars($query_vars)
{
  global $wp_query;
  foreach ($query_vars as $key => $value) {
    if (empty($value) || $value === array()) {
      unset($query_vars[$key]);
    }
  }

  return $query_vars;
}

// whitelists the url param so it is communiated over nav
$GLOBALS['wcpt_whitelist_url_params'] = array('s', 'post_type', 'term', 'taxonomy');
$wcpt_whitelist_url_params = &$GLOBALS['wcpt_whitelist_url_params'];

function wcpt_permit_param($param_name)
{
  if (
    empty($GLOBALS['wcpt_whitelist_url_params']) ||
    !is_array($GLOBALS['wcpt_whitelist_url_params'])
  ) {
    $GLOBALS['wcpt_whitelist_url_params'] = array();
  }

  if (is_array($param_name)) {
    $GLOBALS['wcpt_whitelist_url_params'] = array_merge($GLOBALS['wcpt_whitelist_url_params'], $param_name);
  } else {
    $GLOBALS['wcpt_whitelist_url_params'][] = $param_name;
  }
}

//-- pass params through frontend (js)
add_action('wp_enqueue_scripts', 'wcpt_whitelist_url_params_js');
function wcpt_whitelist_url_params_js()
{
  global $wcpt_whitelist_url_params;

  if (!is_array($wcpt_whitelist_url_params)) {
    $wcpt_whitelist_url_params = array();
  }

  if (count($wcpt_whitelist_url_params)) {
    wp_localize_script('wcpt', 'wcpt_persist_params', array_map('sanitize_text_field', $wcpt_whitelist_url_params));
  }
}
//-- pass params through bankend (php)
add_filter('wcpt_permitted_params', 'wcpt_whitelist_url_params_php', 100, 1);
function wcpt_whitelist_url_params_php($params)
{
  global $wcpt_whitelist_url_params;

  if (!is_array($wcpt_whitelist_url_params)) {
    $wcpt_whitelist_url_params = array();
  }

  if (count($wcpt_whitelist_url_params)) {
    $params = array_merge(array_map('sanitize_text_field', $wcpt_whitelist_url_params), $params);
  }
  return $params;
}

// -- lang param
if (!empty($_GET['lang'])) {
  $wcpt_whitelist_url_params[] = $_GET['lang'];
}

// react app (dom ui) fns
// -- get taxonomy terms
function wcpt_react_app_get_taxonomy_terms_with_children($taxonomy_slug)
{
  $terms = get_terms(
    array(
      'taxonomy' => $taxonomy_slug,
      'hide_empty' => false,
      'parent' => 0 // Get only top-level terms initially
    )
  );

  if (is_wp_error($terms)) {
    return false;
  }

  $formatted_terms = array();
  foreach ($terms as $term) {
    $formatted_term = wcpt_react_app_format_term_with_children($term, $taxonomy_slug);
    if ($formatted_term) {
      $formatted_terms[] = $formatted_term;
    }
  }

  return $formatted_terms;
}

// -- -- helper to format the terms
function wcpt_react_app_format_term_with_children($term, $taxonomy_slug)
{
  $children_terms = get_terms(
    array(
      'taxonomy' => $taxonomy_slug,
      'hide_empty' => false,
      'parent' => $term->term_id
    )
  );

  $label = wcpt_maybe_decode_term_label($term->name);

  if (gettype($label) !== 'string') {
    return false;
  }

  $formatted_term = array(
    'label' => $label,
    'id' => $term->term_id,
    'slug' => $term->slug,
  );

  if (!empty($children_terms)) {
    $children = array();
    foreach ($children_terms as $child) {
      $children[] = wcpt_react_app_format_term_with_children($child, $taxonomy_slug); // Recursively find children
    }

    // Add the 'children' key only if there are child terms
    $formatted_term['children'] = $children;
  }

  return $formatted_term;
}

// -- helper: maybe decode html entities
function wcpt_maybe_decode_term_label($string)
{
  // Common HTML entities to check for
  $entities_patterns = [
    '&quot;',
    '&amp;',
    '&apos;',
    '&#34;',
    '&#38;',
    '&#39;'
  ];

  // Check if any of these patterns exist in the label
  $needs_decode = false;
  foreach ($entities_patterns as $pattern) {
    if (stripos($string, $pattern) !== false) {
      $needs_decode = true;
      break;
    }
  }

  // Only decode if we found entities
  if ($needs_decode) {
    return html_entity_decode($string, ENT_QUOTES | ENT_HTML5, 'UTF-8');
  }

  // Return original if no entities found
  return $string;
}

// -- get product taxonomies
function wcpt_react_app_get_product_taxonomies()
{
  $taxonomies = get_object_taxonomies('product', 'objects');

  $taxonomy_data = array();

  foreach ($taxonomies as $taxonomy) {
    $type = 'custom';
    $label = $taxonomy->label;
    if ($taxonomy->name === 'product_cat') {
      $type = 'category';
    } elseif ($taxonomy->name === 'product_tag') {
      $type = 'tag';
    } elseif (strpos($taxonomy->name, 'pa_') !== false) {
      $type = 'attribute';
      $label = preg_replace('/^Product\s+/', '', $taxonomy->label);
    } elseif ($taxonomy->name === 'product_type') {
      continue;
    }

    $taxonomy_data[] = array(
      'label' => $label,
      'slug' => $taxonomy->name,
      'terms' => null,
      'type' => $type,
    );
  }

  if (!in_array("product_cat", array_column($taxonomy_data, 'slug'))) {
    $taxonomy_data[] = array(
      'label' => 'Product category',
      'slug' => 'product_cat',
      'terms' => null,
      'type' => 'category',
    );
  }

  return $taxonomy_data;
}

// -- get product authors
function wcpt_react_app_get_product_authors()
{
  $args = array(
    'fields' => array('ID', 'display_name'), // Adjust this to get the fields you need
    'orderby' => 'display_name',
    'order' => 'ASC',
    'capability' => 'edit_products' // Only get users with edit_products capability
  );

  $users = get_users($args);

  $user_list = [];
  foreach ($users as $user) {
    if (user_can($user->ID, 'edit_products')) { // Check if the user can edit products
      $user_list[] = [
        'value' => $user->ID,
        'label' => $user->display_name
      ];
    }
  }

  return $user_list;
}

// -- get tables as options
function wcpt_react_app_get_product_tables_select_options()
{
  $options = array();

  $args = array(
    'post_type' => 'wc_product_table',
    'post_status' => 'publish',
    'posts_per_page' => -1,
    'fields' => 'ids',
  );

  $query = new WP_Query($args);

  if ($query->have_posts()) {
    while ($query->have_posts()) {
      $query->the_post();
      $options[] = array(
        'label' => get_the_title(),
        'value' => (string) get_the_ID(),
      );
    }
  }

  wp_reset_postdata();

  return $options;
}

/**
 * For each breakpoint, which saved device supplies the column layout (walk up:
 * phone → tablet → laptop). Uses raw column slots from JSON before inheritance
 * copies are applied.
 *
 * @param array $columns_by_device table_data['columns'] subset.
 * @return array<string,string> device => layout source device key.
 */
function wcpt_column_layout_source_map($columns_by_device)
{
  // We need a "layout source" (which device's column layout is effectively used).
  //
  // Common cases:
  // - tablet/phone columns are truly empty arrays => inherit from larger device.
  // - tablet/phone columns may be stored as a *copy* of laptop/tablet columns,
  //   even when the table is conceptually "inheriting". In that case the arrays
  //   are non-empty, but we still want to treat them as inherited to avoid an
  //   unnecessary device_switch reload on first load.
  $devices = array('laptop', 'tablet', 'phone');

  $parent_of = array(
    'phone' => 'tablet',
    'tablet' => 'laptop',
    'laptop' => null,
  );

  // Normalize columns and compute a stable hash per device.
  $cols_by_device = array();
  $hash_by_device = array();
  foreach ($devices as $d) {
    $cols = isset($columns_by_device[$d]) ? $columns_by_device[$d] : array();
    if (!is_array($cols)) {
      $cols = array();
    }
    $cols_by_device[$d] = $cols;
    $hash_by_device[$d] = md5(wp_json_encode($cols));
  }

  // Decide whether a device should be treated as having its "own" layout.
  // Rule:
  // - empty => not own
  // - non-empty but identical to parent => treat as inherited (not own)
  // - otherwise => own
  $has_own = array();
  foreach ($devices as $d) {
    $cols = $cols_by_device[$d];
    if (!is_array($cols) || !count($cols)) {
      $has_own[$d] = false;
      continue;
    }

    $parent = isset($parent_of[$d]) ? $parent_of[$d] : null;
    if ($parent && isset($hash_by_device[$parent]) && $hash_by_device[$parent] === $hash_by_device[$d]) {
      $has_own[$d] = false;
      continue;
    }

    $has_own[$d] = true;
  }

  $map = array();
  foreach ($devices as $d) {
    if (!empty($has_own[$d])) {
      $map[$d] = $d;
      continue;
    }

    $cursor = isset($parent_of[$d]) ? $parent_of[$d] : null;
    while ($cursor !== null) {
      if (!empty($has_own[$cursor])) {
        $map[$d] = $cursor;
        break;
      }
      $cursor = isset($parent_of[$cursor]) ? $parent_of[$cursor] : null;
    }

    if (!isset($map[$d])) {
      $map[$d] = 'laptop';
    }
  }

  return apply_filters('wcpt_column_layout_source_map', $map, $columns_by_device, $has_own, $hash_by_device);
}

/**
 * Resolve viewport device to the device whose column layout is actually used.
 *
 * @param string      $requested_device laptop|tablet|phone
 * @param array|false $table_data
 * @return string laptop|tablet|phone
 */
function wcpt_resolve_column_layout_device($requested_device, $table_data = false)
{
  if (!in_array($requested_device, array('laptop', 'tablet', 'phone'), true)) {
    $requested_device = 'laptop';
  }

  if (!$table_data) {
    $table_data = wcpt_get_table_data();
  }

  $layout_source_map = (
    !empty($table_data['wcpt_column_layout_source']) &&
    is_array($table_data['wcpt_column_layout_source'])
  )
    ? $table_data['wcpt_column_layout_source']
    : (
      !empty($table_data['columns']) && is_array($table_data['columns'])
      ? wcpt_column_layout_source_map($table_data['columns'])
      : array()
    );

  return isset($layout_source_map[$requested_device])
    ? $layout_source_map[$requested_device]
    : $requested_device;
}

/**
 * Whether to output the device-view loading placeholder for $loop_device when
 * the client requested $requested_device via URL/AJAX. Omitted when both
 * breakpoints share the same effective column layout (column inheritance).
 *
 * @param string               $table_id           Table post ID (string).
 * @param string               $loop_device        laptop|tablet|phone.
 * @param string               $requested_device   laptop|tablet|phone or ''.
 * @param array<string,string> $layout_source_map  from wcpt_column_layout_source_map().
 */
function wcpt_column_inheritance_needs_device_placeholder($table_id, $loop_device, $requested_device, $layout_source_map)
{
  if (
    !$requested_device ||
    !in_array($requested_device, array('laptop', 'tablet', 'phone'), true) ||
    !in_array($loop_device, array('laptop', 'tablet', 'phone'), true) ||
    $loop_device === $requested_device
  ) {
    return false;
  }

  if (!is_array($layout_source_map) || !count($layout_source_map)) {
    return true;
  }

  $req_src = isset($layout_source_map[$requested_device])
    ? $layout_source_map[$requested_device]
    : $requested_device;
  $loop_src = isset($layout_source_map[$loop_device])
    ? $layout_source_map[$loop_device]
    : $loop_device;

  $needs_placeholder = ($loop_src !== $req_src);

  return apply_filters(
    'wcpt_column_inheritance_needs_device_placeholder',
    $needs_placeholder,
    $table_id,
    $loop_device,
    $requested_device,
    $layout_source_map
  );
}

// // make the table inherit columns from the previous device if not set
// add_filter('wcpt_data', 'wcpt_table_inherit_columns', 10, 2);
// function wcpt_table_inherit_columns($table_data, $context)
// {
//   if ($context !== 'view') {
//     return $table_data;
//   }

//   $columns_for_map = (
//     !empty($table_data['columns']) &&
//     is_array($table_data['columns'])
//   )
//     ? $table_data['columns']
//     : array();

//   $table_data['wcpt_column_layout_source'] = wcpt_column_layout_source_map($columns_for_map);

//   $device_priority = array('laptop', 'tablet', 'phone');
//   $previous_columns = array();

//   foreach ($device_priority as $device) {
//     if (empty($table_data['columns'][$device])) {
//       $table_data['columns'][$device] = $previous_columns;
//     } else {
//       $previous_columns = $table_data['columns'][$device];
//     }
//   }

//   return $table_data;
// }

add_filter('wcpt_element', 'wcpt_keep_sidebar_filters_without_header_always_open');
function wcpt_keep_sidebar_filters_without_header_always_open($element)
{
  if (
    !empty($element['type']) &&
    (strpos($element['type'], '_filter') !== false || $element['type'] === 'sort_by') &&
    wcpt_is_filter_heading_empty($element)
  ) {
    $element['accordion_always_open'] = true;
    $element['html_class'] = " wcpt-filter-no-heading";
  }

  return $element;
}

function wcpt_is_filter_heading_empty($element)
{
  if (
    empty($element['heading']) ||
    (
      is_array($element['heading']) && (
        !count($element['heading']) ||
        !is_array($element['heading'][0]) ||
        empty($element['heading'][0]['elements']) ||
        !is_array($element['heading'][0]['elements']) ||
        !count($element['heading'][0]['elements'])
      )
    )
  ) {
    return true;
  }

  return false;
}

function wcpt_editor_more_options_container_start()
{
  ?>
          <!-- more options -->
          <div class="wcpt-editor-row-option wcpt-editor-more-options">
            <?php
}

function wcpt_editor_more_options_container_end()
{
  ?>
            <div class="wcpt-editor-more-options__trigger">
              <span class="wcpt-editor-more-options__trigger__more">+ Show more options</span>
              <span class="wcpt-editor-more-options__trigger__less">- Show less options</span>
              <span class="wcpt-editor-more-options__trigger__dots"></span>
            </div>
          </div>
          <?php
}

// Add speculation rules to exclude certain links from prefetching
add_filter('wp_speculation_rules_href_exclude_paths', 'wcpt_exclude_selectors_from_prefetch', 100, 1);
function wcpt_exclude_selectors_from_prefetch($href_exclude_paths)
{
  // Ensure input is array
  if (!is_array($href_exclude_paths)) {
    $href_exclude_paths = array();
  }

  // Get cart page slug safely
  $cart_page_id = wc_get_page_id('cart');
  $cart_page_slug = $cart_page_id ? basename(get_permalink($cart_page_id)) : 'cart';

  // Add WooCommerce paths that should not be prefetched
  $href_exclude_paths[] = '/' . $cart_page_slug . '/*'; // Cart pages
  $href_exclude_paths[] = '/cart/*'; // Default cart pages
  $href_exclude_paths[] = '/checkout/*';  // Checkout pages  
  $href_exclude_paths[] = '/my-account/*'; // Account pages

  return array_unique($href_exclude_paths); // Remove any duplicates
}

// module: list layout
add_filter('wcpt_style_prop_val', 'wcpt_list_layout_prop_fix', 10, 1);
function wcpt_list_layout_prop_fix($arr)
{
  if (
    $arr['prop'] == 'border-spacing' &&
    !empty($arr['val'])
  ) {
    $val = intval($arr['val']);
    if ($val > 0) {
      $arr['val'] = "0 {$val}px";
    }
  }

  if (
    $arr['prop'] == 'list_layout_enabled'
  ) {
    $arr['prop'] = "";
    $arr['val'] = "";
  }

  return $arr;
}

add_filter('wcpt_container_html_class', 'wcpt_style__list_layout_html_class', 10, 2);
function wcpt_style__list_layout_html_class($class)
{
  if (wcpt_module_is_disabled('list_layout')) {
    return $class;
  }

  $table_data = wcpt_get_table_data();
  $device = wcpt_get_device();

  if (
    !empty($table_data['style'][$device]['[container].wcpt-list-view']) &&
    !empty($table_data['style'][$device]['[container].wcpt-list-view']['list_layout_enabled'])
  ) {
    $class .= ' wcpt-list-view wcpt-list-view--calc';
  }

  return $class;
}

function wcpt_table_csv_includes_all_products($table_data = null)
{
  if (!is_array($table_data)) {
    $table_data = wcpt_get_table_data();
  }

  if (empty($table_data['navigation']) || !is_array($table_data['navigation'])) {
    return false;
  }

  $found = false;
  $walk = function ($node) use (&$walk, &$found) {
    if ($found || !is_array($node)) {
      return;
    }

    if (
      isset($node['type']) &&
      $node['type'] === 'download_csv' &&
      !empty($node['include_all_products'])
    ) {
      $found = true;
      return;
    }

    foreach ($node as $child) {
      if (is_array($child)) {
        $walk($child);
      }
    }
  };

  $walk($table_data['navigation']);

  return $found;
}

function wcpt_frontend_init_token()
{
  static $token = null;

  if ($token === null) {
    $token = wp_generate_password(12, false, false);
  }

  return $token;
}

function wcpt_get_container_attributes()
{
  $table_data = wcpt_get_table_data();

  // Column layout inheritance map: for each device breakpoint, which device's
  // saved columns are actually used (phone→tablet→laptop). Used on the front end
  // to avoid unnecessary device_switch reloads when layouts are identical.
  $layout_map = array();
  if (!empty($table_data['columns']) && is_array($table_data['columns'])) {
    $layout_map = wcpt_column_layout_source_map($table_data['columns']);
  }

  $attributes = sprintf(
    'data-wcpt-table-id="%1$s"
    data-wcpt-query-string="%2$s" 
    data-wcpt-sc-attrs="%3$s"
    data-wcpt-column-layout-source-map="%6$s"
    data-wcpt-encrypted-query-vars="%4$s"
    data-wcpt-encrypted-user-filters="%5$s"
    data-wcpt-result-count-context="%7$s"
    data-wcpt-init="%8$s"
    ',
    $table_data['id'],
    esc_attr(wcpt_get_table_query_string()),
    wcpt_neutralize_shortcode_brackets(esc_attr(wp_json_encode($table_data['query']['sc_attrs']))),
    wcpt_encrypt(json_encode(isset($GLOBALS['wcpt_products']) ? wcpt_cull_query_vars($GLOBALS['wcpt_products']->query_vars) : [])),
    wcpt_encrypt(json_encode(isset($GLOBALS['wcpt_user_filters']) ? $GLOBALS['wcpt_user_filters'] : [])),
    esc_attr(json_encode($layout_map)),
    esc_attr(wp_json_encode(wcpt_get_result_count_context())),
    esc_attr(wcpt_frontend_init_token())
  );

  // Kept off the page query so a download of every page can rebuild the ID list
  // after the sorted-ID cache expires, without querying those products on each view.
  if (
    !empty($GLOBALS['wcpt_query_args']) &&
    is_array($GLOBALS['wcpt_query_args']) &&
    wcpt_table_csv_includes_all_products($table_data)
  ) {
    $attributes .= ' data-wcpt-encrypted-csv-export-query="' . esc_attr(wcpt_encrypt(wp_json_encode(wcpt_cull_query_vars($GLOBALS['wcpt_query_args'])))) . '"';
  }

  return apply_filters('wcpt_container_html_attributes', $attributes);
}

/**
 * Completes unclosed HTML tags in a string using DOMDocument
 * 
 * @param string $content The HTML content to process
 * @return string The content with completed HTML tags
 */
function wcpt_complete_unclosed_tags($content)
{
  // Only process if required libxml version is available
  if (
    defined('LIBXML_DOTTED_VERSION') &&
    version_compare(LIBXML_DOTTED_VERSION, '2.7.0', '>')
  ) {
    $dom = new DOMDocument();
    $html = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body><div>' . $content . '</div></body></html>';

    // Save the current state of error handling
    $_errors = libxml_use_internal_errors(true);

    // Load the HTML with proper encoding and without adding default doctype
    $dom->loadHTML($html, LIBXML_HTML_NODEFDTD);

    // Extract just the div content
    $div = $dom->getElementsByTagName('div')->item(0);
    $processedContent = '';

    // Process each child node of the div
    if ($div) {
      foreach ($div->childNodes as $child) {
        $processedContent .= $dom->saveHTML($child);
      }
    }

    // Restore the previous error handling state
    libxml_use_internal_errors($_errors);

    return $processedContent;
  }

  // Return original content if requirements not met
  return $content;
}

function wcpt_general_style_accordion_open($heading, $selector = '')
{
  ?>
          <div class="wcpt-toggle-options">
            <span class="wcpt-toggle-label">
              <?php wcpt_icon('paint-brush'); ?>
              <?php echo $heading; ?>
              <?php wcpt_icon('chevron-down'); ?>
            </span>
            <div class="wcpt-wrapper" <?php if (!empty($selector))
              echo 'wcpt-model-key="' . $selector . '"'; ?>>
              <?php
}

function wcpt_general_style_accordion_close()
{
  ?>
            </div>
          </div>
          <?php
}

// get property label for current element
function wcpt_property_label($props)
{
  $property_label_html = "";
  extract($props);
  include(WCPT_PLUGIN_PATH . 'templates/property_label.php');
  return $property_label_html;
}

// Enable admin search product table by ID and title
add_action('pre_get_posts', 'wcpt_admin_enable_table_search_by_id');
function wcpt_admin_enable_table_search_by_id($query)
{
  // Bail if we are not in the admin area
  if (!is_admin()) {
    return;
  }

  // Bail if this is not the search query
  if (!$query->is_main_query() || !$query->is_search()) {
    return;
  }

  // Get the current post type
  if (!isset($_GET['post_type']) || $_GET['post_type'] !== 'wc_product_table') {
    return;
  }

  // Get the search term
  $search_term = $query->get('s');

  // Check if the search term is a numeric ID
  if (is_numeric($search_term) && intval($search_term) > 0) {
    // Create a meta query to search by ID or title
    global $wpdb;

    // Remove the original search
    $query->set('s', '');

    // Add search by ID or title using search query
    add_filter('posts_search', function ($search, $wp_query) use ($search_term, $wpdb) {
      // Only modify our specific query
      if ($wp_query->get('post_type') !== 'wc_product_table') {
        return $search;
      }

      $id = intval($search_term);
      $like = '%' . $wpdb->esc_like($search_term) . '%';

      // Search by ID or title
      $search = " AND (($wpdb->posts.ID = $id) OR ($wpdb->posts.post_title LIKE '$like'))";

      return $search;
    }, 10, 2);
  }
}

// Add placeholder text to search input in admin product table search
add_filter('get_search_query', 'wcpt_admin_product_table_search_placeholder');
function wcpt_admin_product_table_search_placeholder($query)
{
  // Only modify the search form on the product table admin page
  global $pagenow, $typenow;

  if (is_admin() && $pagenow === 'edit.php' && $typenow === 'wc_product_table') {
    // Add placeholder text
    add_filter('admin_search_box_placeholder', function ($placeholder) {
      return 'Search by Title or ID';
    });
  }

  return $query;
}

// navigation - other settings
add_filter('wcpt_data', 'wcpt_navigation_other_settings', 10, 2);
function wcpt_navigation_other_settings($table_data, $context)
{
  if ($context !== "view")
    return $table_data;

  $navigation_settings = empty($table_data['navigation_settings']) ? [] : $table_data['navigation_settings'];

  // adaptive filtering
  $options = array(
    "dynamicHideFilters" => "dynamic_hide_filters",
    "dynamicRecount" => "dynamic_recount",
    "dynamicFiltersLazyLoad" => "dynamic_filters_lazy_load",
    "dynamicRecountMax" => "dynamic_recount_max",
    "dynamicFilterTypes" => "dynamic_filter_types",
    "dynamicHideSingleOptionFilters" => "dynamic_hide_single_option_filters",
  );

  foreach ($options as $react_key => $sc_attr_key) {
    if (!empty($navigation_settings[$react_key])) {

      if ($react_key == "dynamicRecountMax") {
        $table_data['query']['sc_attrs'][$sc_attr_key] = $navigation_settings[$react_key];
      } else if (
        $react_key == "dynamicFilterTypes" ||
        $react_key == "dynamicHideSingleOptionFilters"
      ) {
        $snake_case_array = array_map(function ($v) {
          return strtolower(preg_replace('/([a-z])([A-Z])/', '$1_$2', $v));
        }, $navigation_settings[$react_key]);
        $table_data['query']['sc_attrs'][$sc_attr_key] = implode(', ', $snake_case_array);
      } else {
        $table_data['query']['sc_attrs'][$sc_attr_key] = "true";
      }
    }
  }

  // auto scroll
  if (empty($navigation_settings['autoScroll'])) {
    $navigation_settings['autoScroll'] = [];
  }

  foreach (['laptop', 'tablet', 'phone'] as $device) {
    if (empty($table_data['query']['sc_attrs'][$device . "_auto_scroll"])) {
      if (in_array($device, $navigation_settings['autoScroll'])) {
        $table_data['query']['sc_attrs'][$device . "_auto_scroll"] = "true";
        if (empty($table_data['query']['sc_attrs'][$device . "_scroll_offset"])) {
          if (!empty($navigation_settings[$device . 'ScrollOffset'])) {
            $table_data['query']['sc_attrs'][$device . "_scroll_offset"] = $navigation_settings[$device . 'ScrollOffset'];
          }
        }
      } else {
        $table_data['query']['sc_attrs'][$device . "_auto_scroll"] = "false";
      }
    }
  }

  // misc.
  $options = array(
    "disableAjax" => "disable_ajax",
    "disableUrlUpdate" => "disable_url_update",
    "lazyLoad" => "lazy_load",
    "noResultsMessage" => "no_results_message",
    "paginationShowPrevNextIcons" => "pagination_show_prev_next_icons",
    "paginationShowFirstLastIcons" => "pagination_show_first_last_icons",
    "paginationShowFirstLastNumbers" => "pagination_show_first_last_numbers",
  );

  foreach ($options as $react_key => $sc_attr_key) {
    if (
      in_array($react_key, array(
        "paginationShowPrevNextIcons",
        "paginationShowFirstLastIcons",
        "paginationShowFirstLastNumbers",
      ), true)
    ) {
      // Always set explicit true / false values for pagination toggles so
      // defaults from editor settings are carried to frontend and AJAX reloads.
      if (!isset($table_data['query']['sc_attrs'][$sc_attr_key])) {
        $table_data['query']['sc_attrs'][$sc_attr_key] = !empty($navigation_settings[$react_key]) ? "true" : "false";
      }
    } else if (!empty($navigation_settings[$react_key])) {
      $table_data['query']['sc_attrs'][$sc_attr_key] = $navigation_settings[$react_key];
    }
  }

  return $table_data;
}

// convert attribute multiple element to property list element
// add_filter('wcpt_element', 'wcpt_convert_attribute_multiple_to_property_list', 10, 1);
function wcpt_convert_attribute_multiple_to_property_list($element)
{
  if (
    $element['type'] !== 'attribute' ||
    !isset($element['number_of_attributes']) ||
    $element['number_of_attributes'] !== 'multiple'
  ) {
    return $element;
  }

  extract($element);

  $attributes = !empty($attributes) ? $attributes : [];

  if (empty($property_list_options)) {
    return null;
  }

  $property_list_options['rows'] = [];

  if (!isset($attribute_criteria)) {
    $attribute_criteria = "all";
  }

  if ($attribute_criteria === "all" && isset($product) && is_object($product)) {
    $product_attrs = $product->get_attributes();
    $existing_names = array_column($attributes, 'attribute_name');
    foreach ($product_attrs as $key => $attr_obj) {
      // Only global attributes have attribute objects with taxonomy = true
      if (is_a($attr_obj, 'WC_Product_Attribute') && $attr_obj->is_taxonomy()) {
        $attr_name = is_string($key) ? $key : '';
        if (!in_array($attr_name, $existing_names, true)) {
          $attributes[] = [
            'attribute_name' => $attr_name,
            'enable_property_label' => true,
            'property_label_icon_source' => 'included',
            'property_label_text' => '[attribute_name]'
          ];
          $existing_names[] = $attr_name;
        }
      }
    }
    // Filter out attributes not present in the product, and make sure only global (taxonomy) attributes
    $attributes = array_filter($attributes, function ($item) use ($product_attrs) {
      return isset($item['attribute_name'])
        && array_key_exists($item['attribute_name'], $product_attrs)
        && is_a($product_attrs[$item['attribute_name']], 'WC_Product_Attribute')
        && $product_attrs[$item['attribute_name']]->is_taxonomy();
    });
    // Reset array keys
    $attributes = array_values($attributes);
  }

  foreach ($attributes as $item) {
    $inner_attribute = array_merge($element, $item);
    $inner_attribute['number_of_attributes'] = "single";
    $inner_attribute['attribute_name'] = $item['attribute_name'] ?? "";
    $inner_attribute['attribute_type'] = 'global';
    $inner_attribute['property_list_options'] = [];
    $inner_attribute['style'] = [];
    $inner_attribute['condition'] = [];

    $original_attribute_name = wc_attribute_label($inner_attribute['attribute_name']);

    if (empty($inner_attribute['property_label_text'])) {
      $inner_attribute['property_label_text'] = "";
    }

    $property_label_html = str_replace(
      '[attribute_name]',
      $original_attribute_name,
      wcpt_property_label($inner_attribute)
    );

    $inner_attribute['enable_property_label'] = false;

    $condition = isset($empty_relabel) ? [] : [
      "action" => "show",
      "attribute" => substr($inner_attribute['attribute_name'], 3),
      "attribute_enabled" => true,
    ];

    $property_list_options['rows'][] = [
      'property_name' => [
        [
          'style' => [],
          'elements' => [
            [
              'type' => 'raw',
              'content' => $property_label_html,
              "id" => "",
            ]
          ],
          'type' => 'row',
          'id' => "",
        ]
      ],
      'property_value' => [
        [
          'style' => [],
          'elements' => [
            $inner_attribute
          ],
          'type' => 'row',
          'id' => "",
        ]
      ],
      'condition' => $condition,
      'style' => [],
    ];
  }

  wcpt_new_ids($property_list_options);

  return array_merge($property_list_options, ['type' => 'property_list', 'id' => $id]);

}

// Module: auto-generate attribute columns

// add original_index property to table columns
add_filter('wcpt_data', 'wcpt_add_origin_index_on_device_columns', 100, 2);
function wcpt_add_origin_index_on_device_columns($table_data, $context)
{
  if ($context !== 'view') {
    return $table_data;
  }

  $devices = array('laptop', 'tablet', 'phone');
  foreach ($devices as $device) {
    if (empty($table_data['columns'][$device])) {
      $table_data['columns'][$device] = array();
    }
    foreach ($table_data['columns'][$device] as $index => &$column) {
      $column['original_index'] = $index;
    }
    unset($column); // break the reference
  }

  return $table_data;
}

// add original_index property to heading cell html attributes
add_filter('wcpt_heading_cell_html_attributes', 'wcpt_add_original_index_to_heading_cell', 100, 2);
function wcpt_add_original_index_to_heading_cell($attrs, $column)
{
  // For regular type (or no type, or anything else), add original_index property
  $original_index = isset($column['original_index']) ? $column['original_index'] : '';
  $attrs .= ' data-wcpt-original-index="' . esc_attr($original_index) . '"';
  return $attrs;
}

// generate attribute columns from a stable global / custom attribute set
add_filter('wcpt_device_columns', 'wcpt_generate_and_insert_attribute_columns', 100, 2);
function wcpt_generate_and_insert_attribute_columns($device_columns, $device)
{
  if (empty($device_columns)) {
    return $device_columns;
  }

  // First, check if there's any attribute generator column at all.
  $has_attribute_generator = false;
  foreach ($device_columns as $column) {
    if (
      !empty($column['type']) &&
      $column['type'] === 'attribute_column_generator'
    ) {
      $has_attribute_generator = true;
      break;
    }
  }

  if (!$has_attribute_generator) {
    return $device_columns;
  }

  $table_data = wcpt_get_table_data();
  $new_device_columns = array();

  // Stable pool: all global WooCommerce attributes (independent of current page / filters).
  $global_attribute_slugs = array();
  if (function_exists('wc_get_attribute_taxonomies')) {
    foreach (wc_get_attribute_taxonomies() as $attribute) {
      if (!empty($attribute->attribute_name)) {
        $global_attribute_slugs[] = 'pa_' . $attribute->attribute_name;
      }
    }
  }

  foreach ($device_columns as $column) {
    if (!empty($column['type']) && $column['type'] === 'attribute_column_generator') {
      $generator_settings = !empty($column['generator_settings']) && is_array($column['generator_settings'])
        ? $column['generator_settings']
        : array();

      $attribute_source = !empty($generator_settings['attribute_source'])
        ? $generator_settings['attribute_source']
        : '';
      $attribute_order = !empty($generator_settings['attribute_order'])
        ? $generator_settings['attribute_order']
        : '';

      // Backward compatibility for previously saved data using attribute_criteria.
      $legacy_attribute_criteria = !empty($generator_settings['attribute_criteria'])
        ? $generator_settings['attribute_criteria']
        : '';

      if ($attribute_source === '') {
        $attribute_source = ($legacy_attribute_criteria === 'custom') ? 'custom' : 'auto';
      }

      // Default and legacy "most_used" (page-frequency) both become alphabetic.
      if ($attribute_order === '' || $attribute_order === 'most_used') {
        $attribute_order = 'alphabetic';
      }

      // Auto-generated columns always use alphabetic order.
      if ($attribute_source === 'auto') {
        $attribute_order = 'alphabetic';
      }

      // Use the generator column name as a "group" label that can be referenced in child-row settings.
      // Example: generator column named "attribute columns" => child row can include "attribute columns"
      // to pull in all generated attribute columns from this generator instance.
      $generator_group_name = '';
      if (!empty($column['name'])) {
        $generator_group_name = trim(strtolower((string) $column['name']));
      }

      $normalize_attribute_slug = function ($slug) {
        $slug = trim((string) $slug);
        if ($slug === '') {
          return '';
        }
        return (strpos($slug, 'pa_') === 0) ? $slug : 'pa_' . $slug;
      };

      // Parse slug lists from textarea / legacy values and normalize.
      // Accepts: newline-separated (primary), commas, whitespace, or arrays.
      $parse_slug_list = function ($raw) use ($normalize_attribute_slug) {
        if (empty($raw)) {
          return array();
        }

        if (is_array($raw)) {
          $parts = $raw;
        } elseif (is_string($raw)) {
          $parts = preg_split('/[\n\r,]+/', $raw);
        } else {
          return array();
        }

        $list = array();
        foreach ($parts as $part) {
          $part = trim((string) $part);
          if ($part === '') {
            continue;
          }
          // Heal space-joined values like "pa_color pa_size".
          foreach (preg_split('/\s+/', $part) as $piece) {
            $slug = $normalize_attribute_slug($piece);
            if ($slug !== '') {
              $list[] = $slug;
            }
          }
        }

        return array_values(array_unique($list));
      };

      // Custom source list (new key), with legacy fallback.
      $pre_selected_attribute_slugs = array();
      if (!empty($generator_settings['pre_selected_attribute_slugs'])) {
        $pre_selected_attribute_slugs = $parse_slug_list($generator_settings['pre_selected_attribute_slugs']);
      } elseif (!empty($generator_settings['attribute_slugs'])) {
        // Legacy key from older UI versions.
        $pre_selected_attribute_slugs = $parse_slug_list($generator_settings['attribute_slugs']);
      }

      // Custom ordering list for auto source + custom order.
      $ordered_attribute_slugs = array();
      if (!empty($generator_settings['ordered_attribute_slugs'])) {
        $ordered_attribute_slugs = $parse_slug_list($generator_settings['ordered_attribute_slugs']);
      }

      // Attributes to exclude from generated columns
      $excluded_attribute_slugs = array();
      if (!empty($generator_settings['exclude_attributes'])) {
        $excluded_attribute_slugs = $parse_slug_list($generator_settings['exclude_attributes']);
      }

      $auto_pool = $global_attribute_slugs;
      if (!empty($excluded_attribute_slugs)) {
        $auto_pool = array_values(array_diff($auto_pool, $excluded_attribute_slugs));
        $ordered_attribute_slugs = array_values(array_filter($ordered_attribute_slugs, function ($slug) use ($excluded_attribute_slugs) {
          return !in_array($slug, $excluded_attribute_slugs, true);
        }));
      }

      $attribute_slugs = array();
      $max_columns = !empty($generator_settings['max_columns']) ? intval($generator_settings['max_columns']) : 3;
      if ($max_columns < 1) {
        $max_columns = 3;
      }

      if ($attribute_source === 'custom') {
        // Custom source: emit the full selected list (no max_columns cap).
        if (empty($pre_selected_attribute_slugs)) {
          continue;
        }
        if ($attribute_order === 'custom') {
          $attribute_slugs = $pre_selected_attribute_slugs;
        } else {
          // Alphabetic (including legacy most_used mapped above).
          $pool = $pre_selected_attribute_slugs;
          natcasesort($pool);
          $attribute_slugs = array_values($pool);
        }
      } elseif ($attribute_order === 'custom') {
        // Auto source + custom order: prioritize provided order, then append remaining global attrs alphabetically.
        $ordered = array();
        foreach ($ordered_attribute_slugs as $slug) {
          if (in_array($slug, $auto_pool, true)) {
            $ordered[] = $slug;
          }
        }
        $remaining = array_values(array_diff($auto_pool, $ordered));
        natcasesort($remaining);
        $attribute_slugs = array_slice(array_merge($ordered, array_values($remaining)), 0, $max_columns);
      } else {
        // Auto source + alphabetic (default, including legacy most_used).
        $alphabetic = $auto_pool;
        natcasesort($alphabetic);
        $attribute_slugs = array_slice(array_values($alphabetic), 0, $max_columns);
      }

      // Actually generate new columns
      foreach ($attribute_slugs as $taxonomy_name) {
        if (!is_string($taxonomy_name) || empty($taxonomy_name)) {
          continue;
        }
        $attribute_key = preg_replace('/^pa_/', '', $taxonomy_name);
        $heading_text = function_exists('wc_attribute_label')
          ? wc_attribute_label($taxonomy_name)
          : $attribute_key;

        $new_column = $column;
        $new_column['name'] = $taxonomy_name;
        $new_column['id'] = $table_data['id'] . "-" . $attribute_key;
        $new_column['attribute_slug'] = $attribute_key;
        $new_column['type'] = 'generated_attribute';
        $new_column['separate_lines'] = !empty($generator_settings['separate_lines']) ? true : false;
        if ($generator_group_name !== '') {
          $new_column['generated_from_group'] = $generator_group_name;
        }

        // Determine if this attribute is considered "numerical"
        $is_numerical = false;
        $num_sort_attr_slugs = array();
        if (!empty($generator_settings['numerical_sorting_attributes'])) {
          $num_sort_attr_slugs = $parse_slug_list($generator_settings['numerical_sorting_attributes']);
        }
        if (in_array($taxonomy_name, $num_sort_attr_slugs, true)) {
          $is_numerical = true;
        }
        $new_column['attribute_numerical'] = $is_numerical ? true : false;

        $heading_elements = array();
        if (!empty($generator_settings['heading_enabled'])) {
          $heading_elements[] = array(
            'id' => rand(100000, 10000000000),
            'type' => 'text',
            'text' => $heading_text,
            'style' => array(),
          );
          if (!empty($generator_settings['sort_by_column_heading_enabled'])) {
            $orderby_type = $is_numerical ? 'attribute_num' : 'attribute';

            $heading_elements[] = array(
              'orderby' => $orderby_type,
              'meta_key' => '',
              'id' => rand(100000, 10000000000),
              'type' => 'sorting',
              'orderby_attribute' => $taxonomy_name,
            );
          }
          $new_column['heading'] = array(
            'id' => rand(1000, 100000000),
            'content' => array(
              array(
                'id' => rand(1000, 100000000),
                'type' => 'row',
                'condition' => array(),
                'style' => array(),
                'elements' => $heading_elements,
              ),
            ),
          );
        }

        // Single attribute element
        $attribute_element = array_merge(
          $generator_settings,
          array(
            'type' => 'attribute',
            'id' => rand(1000, 100000000),
            'number_of_attributes' => 'single',
            'attribute_name' => $attribute_key,
            'attribute_type' => 'global',
          )
        );

        $new_column['cell'] = array(
          'id' => rand(1000, 100000000),
          'template' => array(
            array(
              'id' => rand(1000, 100000000),
              'type' => 'row',
              'condition' => array(),
              'style' => array(),
              'elements' => array(
                $attribute_element,
              ),
            ),
          ),
        );

        $new_device_columns[] = $new_column;
      }
    } else {
      $new_device_columns[] = $column;
    }
  }

  return $new_device_columns;
}

// add sort ids to heading cell html attributes
add_filter('wcpt_heading_cell_html_attributes', 'wcpt_add_sort_ids_to_heading_cell', 100, 2);
function wcpt_add_sort_ids_to_heading_cell($attrs, $column)
{
  // For generated attribute
  if (isset($column['type']) && $column['type'] === 'generated_attribute') {
    $attribute_slug = isset($column['attribute_slug']) ? $column['attribute_slug'] : '';
    $attribute_sort_as = '';
    if (isset($column['attribute_numerical']) && $column['attribute_numerical']) {
      $attribute_sort_as = 'number';
    }
    $sort_id = 'column_attribute_' . $attribute_slug . ($attribute_sort_as === 'number' ? '_number' : '');
    $attrs .= ' data-wcpt-sort-id="' . esc_attr($sort_id) . '"';
    return $attrs;
  }

  // For regular type (or no type, or anything else), add sort id using original_index property
  $original_index = isset($column['original_index']) ? $column['original_index'] : '';
  $sort_id = 'column_' . $original_index;
  $attrs .= ' data-wcpt-sort-id="' . esc_attr($sort_id) . '"';
  return $attrs;
}

// live styler
require_once(WCPT_PLUGIN_PATH . '/theme_customizer/theme_customizer.php');

/* PRO */

function wcpt_pro_enabled()
{
  return defined('WCPT_PRO');
}

// add a small badge next to pro features
function wcpt_pro_badge()
{
  if (!defined('WCPT_PRO')) {
    ?>
            <span class="wcpt-pro-badge">PRO</span>
            <?php
  }
}

// a disable cover over set of PRO features
function wcpt_pro_cover()
{
  if (!defined('WCPT_PRO')) {
    echo 'wcpt-pro-cover';
  }
}

// disable and print a PRO select option with badge
function wcpt_pro_option($val, $label)
{
  if (!defined('WCPT_PRO')) {
    $label = $label . ' (PRO only)';
    $disabled = 'disabled';
  } else {
    $disabled = '';
  }
  ?>
          <option value="<?php echo $val; ?>" <?php echo $disabled; ?>>
            <?php echo $label; ?>
          </option>
          <?php
}

// disable and print a PRO radio option with badge
function wcpt_pro_radio($val, $label, $mkey)
{
  ?>
          <label>
            <input type="radio" value="<?php echo $val; ?>" wcpt-model-key="<?php echo $mkey; ?>" <?php echo defined('WCPT_PRO') ? '' : 'disabled'; ?>>
            <?php echo $label;
            wcpt_pro_badge(); ?>
          </label>
          <?php
}

// disable and print a PRO checkbox option with badge
function wcpt_pro_checkbox($val, $label, $mkey)
{
  $is_pro = defined('WCPT_PRO');
  ?>
          <label<?php echo $is_pro ? '' : ' class="wcpt-pro-disabled-option"'; ?>>
            <input type="checkbox" value="<?php echo $val; ?>" wcpt-model-key="<?php echo $mkey; ?>" <?php echo $is_pro ? '' : 'disabled'; ?>>
            <span class="wcpt-pro-disabled-option__label"><?php echo $label; ?></span>
            <?php wcpt_pro_badge(); ?>
            </label>
            <?php
}

// include PRO materials
if (file_exists(WCPT_PLUGIN_PATH . 'pro/')) {
  require_once(WCPT_PLUGIN_PATH . 'pro/functions.php');
  require_once(WCPT_PLUGIN_PATH . 'pro/condition.php');
  require_once(WCPT_PLUGIN_PATH . 'pro/readable-urls.php');
}

// Lite-only: optional deactivation feedback modal on plugins.php
if (!defined('WCPT_PRO') && file_exists(WCPT_PLUGIN_PATH . 'deactivation-feedback/deactivation-feedback.php')) {
  require_once(WCPT_PLUGIN_PATH . 'deactivation-feedback/deactivation-feedback.php');
}

// manage WCPT All Product Tables page columns
add_filter('manage_wc_product_table_posts_columns', 'wcpt_set_shortcode_column');
function wcpt_set_shortcode_column($columns)
{
  $new_columns = array();
  foreach ($columns as $name => $label) {
    $new_columns[$name] = $label;
    if ($name == 'title') {
      $new_columns['shortcode'] = __('Shortcode', 'wc-product-table');
    }
  }
  return $new_columns;
}

// add shortcode column in WCPT All Product Tables page
add_action('manage_wc_product_table_posts_custom_column', 'wcpt_shortcode_column', 10, 2);
function wcpt_shortcode_column($column, $post_id)
{
  switch ($column) {
    case 'shortcode':
      $shortcode = '[product_table id="' . $post_id . '"]';
      ?>
                <div class="wcpt-sc-display-wrapper">
                  <input class="wcpt-sc-display" value="<?php echo esc_html($shortcode); ?>"
                    onClick="this.setSelectionRange(0, this.value.length)" readonly />
                  <span class="wcpt-sc-display-copy-button" title="Click to copy">
                    <span class="wcpt-sc-display-copy-button-icon">
                      <?php echo wcpt_icon('copy'); ?>
                    </span>
                    <span class="wcpt-sc-display-copy-button-success">
                      <?php echo wcpt_icon('check'); ?>
                    </span>
                  </span>
                </div>
                <?php
                break;
  }
}

// Add styles and scripts to product table index pages
add_action('admin_head-edit.php', 'wcpt_insert_shortcode_column_styles');
function wcpt_insert_shortcode_column_styles()
{
  global $post_type;
  if ($post_type !== 'wc_product_table')
    return;
  ?>
            <style>
              .wcpt-sc-display-wrapper {
                display: flex;
                align-items: center;
                width: 250px;
                position: relative;
              }

              .wcpt-sc-display {
                flex: 1;
                min-width: 0;
                padding: 8px 32px 8px 8px;
                border: 1px solid #ddd;
                border-radius: 4px;
                background: #f7f7f7;
                font-family: monospace;
                font-size: 13px;
                line-height: 1.4;
              }

              .wcpt-sc-display-copy-button {
                position: absolute;
                right: 8px;
                display: flex;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                padding: 4px;
                top: 50%;
                transform: translateY(-50%);
              }

              .wcpt-sc-display-copy-button svg {
                width: 14px;
                height: 14px;
                display: block;
              }

              .wcpt-sc-display-copy-button-success {
                display: none;
              }

              .wcpt-sc-display-copy-button-success svg {
                color: #4CAF50;
              }

              .wcpt-sc-display-copy-button.copied .wcpt-sc-display-copy-button-icon {
                display: none;
              }

              .wcpt-sc-display-copy-button.copied .wcpt-sc-display-copy-button-success {
                display: block;
              }
            </style>
            <script>
              jQuery(document).ready(function ($) {
                $('.wcpt-sc-display-copy-button').on('click', function () {
                  var $this = $(this);
                  var $input = $this.siblings('.wcpt-sc-display');
                  $input.select();
                  document.execCommand('copy');
                  $this.addClass('copied');
                  setTimeout(function () {
                    $this.removeClass('copied');
                  }, 700);
                });
              });
            </script>
            <?php
}

// make shortcode column sortable in WCPT All Product Tables page
add_filter('manage_edit-wc_product_table_sortable_columns', 'wcpt_shortcode_column_sortable');
function wcpt_shortcode_column_sortable($columns)
{
  $columns['shortcode'] = 'id';
  return $columns;
}

// terms for variation
add_action('wp_ajax_wcpt_get_attribute_terms', 'wcpt_get_attribute_terms_ajax');
function wcpt_get_attribute_terms_ajax()
{
  if (empty($_POST['taxonomy'])) {
    return false;
  }

  $terms = get_terms(
    array(
      'taxonomy' => (string) $_POST['taxonomy'],
      'hide_empty' => false,
      'orderby' => 'menu_order',
    )
  );

  if (is_wp_error($terms)) {
    return false;
  }

  foreach ($terms as &$term) {
    $term_obj = get_term($term->term_id, (string) $_POST['taxonomy']);
    $term->name = esc_html($term_obj->name);
  }

  wp_send_json($terms);
}

// get matching variation from attribute_terms
function wcpt_find_matching_product_variation($product, $attributes)
{
  foreach ($attributes as $key => $value) {
    if (strpos($key, 'attribute_') === 0) {
      continue;
    }

    unset($attributes[$key]);
    $attributes[sprintf('attribute_%s', $key)] = $value;
  }

  if (class_exists('WC_Data_Store')) {
    $table_data_store = WC_Data_Store::load('product');
    return $table_data_store->find_matching_product_variation($product, $attributes);

  } else {
    return $product->get_matching_variation($attributes);

  }
}

function wcpt_find_closest_matching_product_variation($product, $attributes)
{
  // iterate the variations
  $partial_match = false; // variation has some extra attributes
  $matched_variation = false;
  $variation_attributes = array(); // attributes of the complete / partial variation (used for pre-set in form)
  $last_attributes_diff = 100000; // extra attributes in the last partial match variation
  $total_attributes = count(array_keys($attributes));

  // wmpl
  global $sitepress;
  if (
    !empty($sitepress) &&
    $sitepress->get_default_language() !== $sitepress->get_current_language()
  ) {
    $_attributes = array();
    foreach ($attributes as $attr => $term_slug) {
      $term = get_term_by('slug', $term_slug, substr($attr, 10));
      $_attributes[$attr] = $term->slug;
    }

    $attributes = $_attributes;
  }

  $variations = wcpt_get_variations($product);
  foreach ($variations as $variation) {
    // skip if variation has too few attributes
    $total_variation_attributes = count(array_keys($variation['attributes']));
    if ($total_variation_attributes < $total_attributes) {
      continue;
    }

    // all the desired attributes must be in the variation
    $match = true;
    foreach ($attributes as $attribute => $term) {
      // skip variation if it does not have a desired attribute / match
      if (
        empty($variation['attributes'][$attribute]) ||
        $variation['attributes'][$attribute] !== $term
      ) {
        $match = false;
        break;
      }
    }

    if (!$match) {
      continue;

    } else {

      // complete match
      $attributes_diff = $total_variation_attributes - $total_attributes;
      if (!$attributes_diff) {
        return array(
          'type' => 'complete_match',
          'variation' => $variation,
          'variation_id' => $variation['variation_id'],
          'variation_attributes' => $variation['attributes']
        );

        // partial match
      } else if ($attributes_diff < $last_attributes_diff) {
        $partial_match = $variation['variation_id'];
        $variation_attributes = $variation['attributes'];
        $last_attributes_diff = $attributes_diff;
        $matched_variation = $variation;

      }

    }

  }

  if ($partial_match) {
    return array(
      'type' => 'partial_match',
      'variation' => $matched_variation,
      'variation_id' => $partial_match,
      'variation_attributes' => $variation_attributes,
    );

  } else {
    return false;

  }

}

// Backward-compatible alias for legacy typo in helper name.
function wcpt_find_closests_matching_product_variation($product, $attributes)
{
  return wcpt_find_closest_matching_product_variation($product, $attributes);
}

// get variations array for the product
// Assign through $GLOBALS. WP-CLI loads WordPress from inside a method, so a
// file-scope assignment never becomes a global and array_keys() then receives null.
$GLOBALS['wcpt_variations_cache'] = array();

/**
 * Role context for variation cache keys (prices can differ by role / login state).
 */
function wcpt_variations_cache_role_context()
{
  if (!is_user_logged_in()) {
    return 'guest';
  }

  $roles = (array) wp_get_current_user()->roles;
  sort($roles);

  return $roles ? implode('|', $roles) : 'guest';
}

/**
 * Per-product cache version — bumped when product or its variations change.
 */
function wcpt_get_product_row_version($product_id)
{
  return (int) get_post_meta((int) $product_id, '_wcpt_row_cache_version', true);
}

/**
 * Invalidate cached variation data (and row cache) for a product.
 */
function wcpt_invalidate_product_variations_cache($product_id)
{
  $product_id = (int) $product_id;
  if (!$product_id) {
    return;
  }

  global $wcpt_variations_cache;
  if (!is_array($wcpt_variations_cache)) {
    $wcpt_variations_cache = array();
  }

  foreach (array_keys($wcpt_variations_cache) as $key) {
    if (
      $key === (string) $product_id ||
      strpos((string) $key, $product_id . '_') === 0
    ) {
      unset($wcpt_variations_cache[$key]);
    }
  }

  update_post_meta($product_id, '_wcpt_row_cache_version', wcpt_get_product_row_version($product_id) + 1);

  do_action('wcpt_product_row_cache_bumped', $product_id);
}

/**
 * Build the processed variations array for a variable product.
 */
function wcpt_build_variations_for_product($product)
{
  $variations = apply_filters('wcpt_get_variations', $product->get_available_variations());

  foreach ($variations as &$variation) {
    foreach ($variation['attributes'] as $attr => $term) {
      $taxonomy = substr($attr, 10);

      // Only check taxonomy existence for pa_ attributes
      if (
        substr($taxonomy, 0, 3) === 'pa_' &&
        !taxonomy_exists(urldecode($taxonomy))
      ) {
        unset($variation['attributes'][$attr]);
      }
    }

    if ($variation['display_price']) {
      $variation['display_price'] = wcpt_price_decimal($variation['display_price']);
    }

    if ($variation['display_regular_price']) {
      $variation['display_regular_price'] = wcpt_price_decimal($variation['display_regular_price']);
    }

    $variation['wcpt_gtin'] = get_post_meta($variation['variation_id'], '_global_unique_id', true);
  }
  unset($variation);

  return $variations;
}

function wcpt_discount_table_prepare_variations($variations)
{
  if (function_exists('wcpt_discount_table_attach_variation_rows')) {
    return wcpt_discount_table_attach_variation_rows($variations);
  }

  return $variations;
}

function wcpt_get_variations($product = '')
{
  global $wcpt_variations_cache;
  if (!is_array($wcpt_variations_cache)) {
    $wcpt_variations_cache = array();
  }

  if (gettype($product) !== 'object') {
    $product = wc_get_product($product);
  }

  if (!$product || !$product->is_type('variable')) {
    return false;
  }

  $id = $product->get_id();
  $request_cache_key = $id . '_' . md5(wcpt_variations_cache_role_context());

  if (!empty($wcpt_variations_cache[$request_cache_key])) {
    $variations = wcpt_discount_table_prepare_variations($wcpt_variations_cache[$request_cache_key]);
    $wcpt_variations_cache[$request_cache_key] = $variations;
    return $variations;
  }

  $cached = apply_filters('wcpt_variations_cache_get', false, $id, $product);
  if ($cached !== false && is_array($cached)) {
    $cached = wcpt_discount_table_prepare_variations($cached);
    $wcpt_variations_cache[$request_cache_key] = $cached;
    return $cached;
  }

  $variations = wcpt_build_variations_for_product($product);
  $variations = wcpt_discount_table_prepare_variations($variations);

  do_action('wcpt_variations_cache_set', $variations, $id, $product);

  $wcpt_variations_cache[$request_cache_key] = $variations;

  return $variations;
}

// get default variation for current product
function wcpt_get_default_variation($product)
{
  if (!$default_attributes = $product->get_default_attributes()) {
    return false;
  }

  $_default_attributes = array();
  foreach ($default_attributes as $key => $value) {
    $_default_attributes['attribute_' . $key] = $value;
  }

  return wcpt_find_closest_matching_product_variation($product, $_default_attributes);
}

// check if current variation is incomplete
function wcpt_is_incomplete_variation($product, $variation)
{

  foreach ($product->get_variation_attributes() as $attribute => $terms) {
    if (substr($attribute, 0, 3) !== 'pa_') { // custom attribute
      $attribute = sanitize_title($attribute);
    }

    if (empty($variation['attributes']['attribute_' . $attribute])) {
      return true;
    }
  }

  return false;
}

// check if all variations are out of stock
function wcpt_all_variations_out_of_stock($product_id)
{
  $product_id = (int) $product_id;
  if (!$product_id) {
    return true;
  }

  $product = wc_get_product($product_id);
  if (!$product) {
    return true;
  }

  $children = array_values(array_filter(array_map('intval', (array) $product->get_children())));
  if (!$children) {
    return true;
  }

  global $wpdb;
  $lookup = $wpdb->wc_product_meta_lookup;
  if ($lookup) {
    $ids_sql = implode(',', $children);
    $statuses = $wpdb->get_col("SELECT stock_status FROM {$lookup} WHERE product_id IN ({$ids_sql})");
    if (is_array($statuses) && count($statuses) === count($children)) {
      foreach ($statuses as $status) {
        if ($status === 'instock' || $status === 'onbackorder') {
          return false;
        }
      }
      return true;
    }
  }

  foreach ($children as $variation_id) {
    $variation = wc_get_product($variation_id);
    if ($variation && $variation->is_in_stock()) {
      return false;
    }
  }

  return true;
}

/* clear product transients */
add_action('before_delete_post', 'wcpt_clear_product_transients');
add_action('save_post', 'wcpt_clear_product_transients');
add_action('woocommerce_product_set_stock', 'wcpt_clear_product_transients_on_stock_change', 10, 1);
function wcpt_clear_product_transients($post_id)
{
  if (wp_is_post_revision($post_id) || wp_is_post_autosave($post_id)) {
    return;
  }

  $post_type = get_post_type($post_id);

  if ($post_type === 'product') {
    wcpt_invalidate_product_variations_cache($post_id);
  } elseif ($post_type === 'product_variation') {
    $parent_id = wp_get_post_parent_id($post_id);
    if ($parent_id) {
      wcpt_invalidate_product_variations_cache($parent_id);
    }
  }
}

function wcpt_clear_product_transients_on_stock_change($product)
{
  if (!$product) {
    return;
  }

  $product_id = $product->get_id();

  if ($product->is_type('variation')) {
    $parent_id = $product->get_parent_id();
    if ($parent_id) {
      wcpt_invalidate_product_variations_cache($parent_id);
    }
  } elseif ($product->is_type('variable') || $product->is_type('simple')) {
    wcpt_invalidate_product_variations_cache($product_id);
  }
}

// links to duplicate / export product table post
add_filter('post_row_actions', 'wcpt_duplicate_export_post_link', 10000, 2);
function wcpt_duplicate_export_post_link($actions, $post)
{
  if (
    current_user_can('edit_posts') &&
    $post->post_type == 'wc_product_table'
  ) {
    if (defined('WCPT_PRO')) {
      $actions['duplicate'] = '<a href="' . wp_nonce_url('admin.php?action=wcpt_duplicate_post_as_draft&post=' . $post->ID, WCPT_PLUGIN_PATH, 'duplicate_nonce') . '" title="Duplicate this table">Duplicate</a>';
      $actions['export'] = '<a href="#" class="wcpt-export-single-table" data-id="' . $post->ID . '" title="Export this table">Export</a>';
    } else {
      $actions['duplicate'] = '<span style="color: #999">Duplicate (PRO)</span>';
      $actions['export'] = '<span style="color: #999">Export (PRO)</span>';
    }

  }
  return $actions;
}

// gets the required filter from nav -- recursive
// Rows rendered by wcpt_parse_2(). A multi-column row prints columns.elements
// and leaves the flat elements list unused, so that list must not count.
function wcpt_nav_collect_rendered_rows($rows, &$elements)
{
  if (!is_array($rows)) {
    return;
  }

  foreach ($rows as $row) {
    if (!is_array($row)) {
      continue;
    }

    $column_count = !empty($row['column_count']) ? (int) $row['column_count'] : 1;

    if (
      $column_count > 1 &&
      !empty($row['columns']['elements']) &&
      is_array($row['columns']['elements'])
    ) {
      foreach ($row['columns']['elements'] as $column_rows) {
        if (!is_array($column_rows)) {
          continue;
        }
        foreach ($column_rows as $column_row) {
          if (!is_array($column_row)) {
            continue;
          }
          foreach ($column_row as $element) {
            if (is_array($element)) {
              $elements[] = $element;
            }
          }
        }
      }
    } elseif (!empty($row['elements']) && is_array($row['elements'])) {
      foreach ($row['elements'] as $element) {
        if (is_array($element)) {
          $elements[] = $element;
        }
      }
    }
  }
}

// Navigation elements that are actually printed. Unused column copies are skipped.
function wcpt_nav_rendered_filter_elements($table_data)
{
  $elements = array();

  if (empty($table_data['navigation']) || !is_array($table_data['navigation'])) {
    return $elements;
  }

  $navigation = $table_data['navigation'];

  if (!empty($navigation['laptop']['left_sidebar'])) {
    wcpt_nav_collect_rendered_rows($navigation['laptop']['left_sidebar'], $elements);
  }

  if (!empty($navigation['laptop']['header']['rows']) && is_array($navigation['laptop']['header']['rows'])) {
    foreach ($navigation['laptop']['header']['rows'] as $row) {
      if (empty($row['columns']) || !is_array($row['columns'])) {
        continue;
      }

      $enabled = isset($row['columns_enabled']) ? $row['columns_enabled'] : '';
      foreach (array('left', 'center', 'right') as $position) {
        if (false === strpos($enabled, $position)) {
          continue;
        }
        if (!empty($row['columns'][$position]['template'])) {
          wcpt_nav_collect_rendered_rows($row['columns'][$position]['template'], $elements);
        }
      }
    }
  }

  if (!empty($navigation['phone']) && is_array($navigation['phone'])) {
    wcpt_nav_collect_rendered_rows($navigation['phone'], $elements);
  }

  return $elements;
}

function wcpt_check_if_nav_has_filter($arr, $type, $second = false)
{
  if (null === $arr) {
    $arr = wcpt_nav_rendered_filter_elements(wcpt_get_table_data());
  }

  if (!is_array($arr)) {
    return false;
  }

  // A range slider is not a term filter, so it cannot satisfy "trigger matching filter".
  if ($type === 'range_filter') {
    return false;
  }

  foreach ($arr as $key => &$val) {
    if (
      $key === 'type' &&
      $val === $type &&
      (
        !$second ||
        ($type === 'taxonomy_filter' && isset($arr['taxonomy']) && $second === $arr['taxonomy']) ||
        ($type === 'attribute_filter' && isset($arr['attribute_name']) && $second === $arr['attribute_name']) ||
        ($type === 'brand_filter' && $second === 'product_brand')
      )
    ) {
      return true;
    } else if (
      gettype($val) == 'array' &&
      TRUE === wcpt_check_if_nav_has_filter($val, $type, $second)
    ) {
      return true;
    }
  }

  return false;
}

// ensure search settings are attached
add_filter('wcpt_settings', 'wcpt_settings__search', 2, 10);
function wcpt_settings__search($table_data, $ctx)
{
  if (!function_exists('wc_get_attribute_taxonomies')) {
    return $table_data;
  }

  // update attribute and custom field list

  // attribute integrity
  $attributes = array();
  foreach (wc_get_attribute_taxonomies() as $attribute) {
    $match = false;
    if (isset($table_data['search']['attribute'])) {
      foreach ($table_data['search']['attribute']['items'] as $item) {
        if ($item['item'] === $attribute->attribute_name) {
          $attributes[] = $item;
          $match = true;
          break;
        }
      }
    }

    if (!$match) {
      $attributes[] = array(
        'item' => $attribute->attribute_name,
        'label' => $attribute->attribute_label,
        'enabled' => true,
        'custom_rules_enabled' => false,
        'rules' => array(
          'phrase_exact_enabled' => true,
          'phrase_exact_score' => 100,

          'phrase_like_enabled' => true,
          'phrase_like_score' => 60,

          'keyword_exact_enabled' => true,
          'keyword_exact_score' => 40,

          'keyword_like_enabled' => true,
          'keyword_like_score' => 20,
        )
      );
    }
  }

  $table_data['search']['attribute']['items'] = $attributes;

  // custom field integrity
  if (!isset($table_data['search']['custom_field'])) {
    $table_data['search']['custom_field'] = array();
  }
  if (!isset($table_data['search']['custom_field']['items'])) {
    $table_data['search']['custom_field']['items'] = array();
  }

  // The storefront already uses the saved field list. Discovering keys scans
  // post meta for the whole catalog, so it stays in the table editor.
  if ($ctx !== 'edit') {
    return $table_data;
  }

  $custom_fields = array();
  foreach (wcpt_get_product_custom_fields() as $meta_name) {
    $match = false;

    // get previous settings
    foreach ($table_data['search']['custom_field']['items'] as $item) {
      if ($item['item'] == $meta_name) {
        $custom_fields[] = $item;
        $match = true;
        break;
      }
    }

    // generate fresh settings
    if (!$match) {
      $custom_fields[] = array(
        'item' => $meta_name,
        'label' => $meta_name,
        'enabled' => true,
        'custom_rules_enabled' => false,
        'rules' => array(
          'phrase_exact_enabled' => true,
          'phrase_exact_score' => 80,

          'phrase_like_enabled' => true,
          'phrase_like_score' => 60,

          'keyword_exact_enabled' => true,
          'keyword_exact_score' => 40,

          'keyword_like_enabled' => true,
          'keyword_like_score' => 20,
        )
      );
    }
  }

  $table_data['search']['custom_field']['items'] = $custom_fields;

  return $table_data;
}

function wcpt_get_product_custom_fields()
{
  if (isset($GLOBALS['WCPT_CF']) && is_array($GLOBALS['WCPT_CF'])) {
    return $GLOBALS['WCPT_CF'];
  }

  $custom_fields = get_transient('wcpt_custom_fields');
  if (!is_array($custom_fields)) {
    global $wpdb;

    // Private keys dominate an unordered scan, so exclude them here. An empty
    // list is still cached: get_transient() returns false only on a miss.
    $custom_fields = $wpdb->get_col(
      "SELECT DISTINCT {$wpdb->postmeta}.meta_key
      FROM {$wpdb->postmeta}
      INNER JOIN {$wpdb->posts} ON {$wpdb->posts}.ID = {$wpdb->postmeta}.post_id
      WHERE {$wpdb->posts}.post_type = 'product'
        AND {$wpdb->postmeta}.meta_key NOT LIKE '\_%'
        AND {$wpdb->postmeta}.meta_key != 'total_sales'
      LIMIT 200"
    );

    if (!is_array($custom_fields)) {
      $custom_fields = array();
    }

    set_transient('wcpt_custom_fields', $custom_fields, WEEK_IN_SECONDS);
  }

  $GLOBALS['WCPT_CF'] = $custom_fields;
  return $custom_fields;
}

// ensure product brand taxonomy is accounted for in the archive override settings
add_filter('wcpt_settings', 'wcpt_settings__archive_override_taxonomies', 2, 10);
function wcpt_settings__archive_override_taxonomies($settings, $ctx)
{
  if (empty($settings['archive_override']['brand'])) {
    $settings['archive_override']['brand'] = array(
      "default" => "default",
      "other_rules" => array(
        "attribute" => array(),
        "table_id" => ""
      )
    );
  }

  // Normalize legacy automatic/manual → on for settings UI / runtime
  if (
    !empty($settings['archive_override']['override_method']) &&
    in_array($settings['archive_override']['override_method'], array('automatic', 'manual'), true)
  ) {
    $settings['archive_override']['override_method'] = 'on';
  }

  return $settings;
}


// refresh custom field list 
add_action('admin_init', 'wcpt_refresh_custom_fields');
function wcpt_refresh_custom_fields()
{
  if (
    is_admin() &&
    !empty($_GET['wcpt_refresh_custom_fields']) &&
    current_user_can('manage_options') // Only allow administrators
  ) {
    delete_transient('wcpt_custom_fields');
    wp_safe_redirect(admin_url('edit.php?post_type=wc_product_table&page=wcpt-settings#search'));
  }
}

/* ajax add to cart */
add_action('wc_ajax_wcpt_cart', 'wcpt_cart');
add_action('wp_ajax_wcpt_cart', 'wcpt_cart');
add_action('wp_ajax_nopriv_wcpt_cart', 'wcpt_cart');
function wcpt_cart()
{
  // note: 'wcpt_process_cart_payload' runs earlier at wp_loaded this is just response to the ajax request

  $in_cart = array();
  $in_cart_total = array();

  $product_table_cart_action = !empty($_REQUEST['wcpt_payload']) && (!empty($_REQUEST['wcpt_payload']['products']) || !empty($_REQUEST['wcpt_payload']['variation_form']));

  foreach (WC()->cart->get_cart() as $item => $values) {
    if ( // criteria for skipping item from count
      !$values['quantity'] ||
      !apply_filters('wcpt_permit_item_in_cart_count', TRUE, $values)
    ) {
      continue;
    }

    // variation
    if (!empty($values['variation_id'])) {
      if (empty($in_cart[$values['product_id']])) {
        $in_cart[$values['product_id']] = array();
        $in_cart_total[$values['product_id']] = array();
      }

      if (empty($in_cart[$values['product_id']][$values['variation_id']])) {
        $in_cart[$values['product_id']][$values['variation_id']] = (string) $values['quantity'];
      } else {
        $in_cart[$values['product_id']][$values['variation_id']] = (string) ((float) $in_cart[$values['product_id']][$values['variation_id']] + $values['quantity']);
      }

      if (empty($in_cart_total[$values['product_id']][$values['variation_id']])) {
        $in_cart_total[$values['product_id']][$values['variation_id']] = $values['line_subtotal'];
      } else {
        $in_cart_total[$values['product_id']][$values['variation_id']] = (string) ((float) $in_cart_total[$values['product_id']][$values['variation_id']] + $values['line_subtotal']);
      }

      // other than variation
    } else {
      if (!isset($in_cart[$values['product_id']])) {
        $in_cart[$values['product_id']] = 0;
      }
      $in_cart[$values['product_id']] += (string) $values['quantity'];

      if (!isset($in_cart_total[$values['product_id']])) {
        $in_cart_total[$values['product_id']] = 0;
      }

      $in_cart_total[$values['product_id']] += $values['line_subtotal'];

    }

  }

  $notice = '';
  $success = !wc_notice_count('error');
  $mini_cart = '';
  if ($product_table_cart_action) {
    // collect errors
    if (!$success) {
      ob_start();
      wc_print_notices();
      $notice = ob_get_clean();
    }

    // clear add to cart notices
    wc_clear_notices();

    // collect mini cart
    ob_start();
    woocommerce_mini_cart();
    $mini_cart = ob_get_clean();
  }

  ob_start();
  include_once(apply_filters('wcpt_template', WCPT_PLUGIN_PATH . 'templates/cart-widget.php', 'cart-widget.php'));
  $cart_widget = ob_get_clean();

  $payload = array(); // @TODO: only use one
  if (!empty($_REQUEST['_wcpt_payload'])) {
    $payload = $_REQUEST['_wcpt_payload'];
  } else if (!empty($_REQUEST['wcpt_payload'])) {
    $payload = $_REQUEST['wcpt_payload'];
  }

  $table_data = array(
    'success' => $success,
    'cart_hash' => apply_filters('woocommerce_add_to_cart_hash', WC()->cart->get_cart_for_session() ? md5(json_encode(WC()->cart->get_cart_for_session())) : '', WC()->cart->get_cart_for_session()),
    'cart_quantity' => WC()->cart->get_cart_contents_count(),
    'in_cart' => $in_cart,
    'in_cart_total' => $in_cart_total,
    'notice' => $notice,
    'payload' => $payload,
    'cart_widget' => $cart_widget,
    'fragments' => apply_filters(
      'woocommerce_add_to_cart_fragments',
      array(
        'div.widget_shopping_cart_content' => '<div class="widget_shopping_cart_content">' . $mini_cart . '</div>',
      )
    ),
    'product_table_cart_action' => $product_table_cart_action,
  );

  wp_send_json($table_data);
}

add_filter('wcpt_template', 'wcpt_get_template_from_theme', 10, 2);
function wcpt_get_template_from_theme($location, $template)
{
  $template = wcpt_safe_template_filename($template);
  if ($template === '') {
    return $location;
  }

  if (file_exists(get_stylesheet_directory() . '/wc-product-table/' . $template)) { // child theme
    return get_stylesheet_directory() . '/wc-product-table/' . $template;

  } else if (file_exists(get_template_directory() . '/wc-product-table/' . $template)) { // parent theme
    return get_template_directory() . '/wc-product-table/' . $template;
  }

  return $location;
}

function wcpt_is_theme_template($template_path)
{
  $template_path = wp_normalize_path((string) $template_path);
  foreach (array(get_stylesheet_directory(), get_template_directory()) as $dir) {
    $dir = wp_normalize_path((string) $dir);
    if ($dir && strpos($template_path, trailingslashit($dir)) === 0) {
      return true;
    }
  }

  return false;
}

function wcpt_sanitize_custom_template_name($template_name)
{
  $template_name = basename(str_replace('\\', '/', (string) $template_name));
  $template_name = preg_replace('/\.php$/i', '', $template_name);
  $template_name = preg_replace('/[^A-Za-z0-9._-]/', '', $template_name);

  return $template_name;
}

function wcpt_get_custom_theme_template_path($template_name)
{
  if (!defined('WCPT_PRO')) {
    return '';
  }

  $template_name = wcpt_sanitize_custom_template_name($template_name);
  if ($template_name === '') {
    return '';
  }

  $template_file = $template_name . '.php';
  $template_path = apply_filters('wcpt_template', '', $template_file);

  if (
    !$template_path ||
    !file_exists($template_path) ||
    !wcpt_is_theme_template($template_path)
  ) {
    return '';
  }

  return $template_path;
}

function wcpt_get_table_query_string()
{

  $table_data = wcpt_get_table_data();
  $table_id = $table_data['id'];

  $query_string_arr = array();

  foreach ($_GET as $key => $val) {

    if (
      !in_array(
        strtolower($key),
        apply_filters('wcpt_permitted_params', [])
      ) &&
      (
        empty($val) ||
        0 !== strpos($key, (string) $table_id) || // table id should be key prefix
        in_array(
          strtolower($key),
          array( // excluded
            $table_id . '_sc_attrs',
            $table_id . '_url',
          )
        )
      )

    ) {
      continue;
    }

    if (
      is_array($val)
      &&
      count(array_filter($val, 'is_string')) === count($val)
    ) {
      $imploded_val = implode('', $val);
      if (!$imploded_val) {

        continue;
      }

      $val = array_unique(array_values($val));
    }


    // build_query() writes values as-is. Percent-encode visitor text so a
    // bracket cannot survive into the container attribute and be parsed as
    // a shortcode. Arrays stay arrays; each string inside is encoded.
    $query_string_arr[rawurlencode((string) $key)] = wcpt_encode_query_component($val);
  }

  return str_replace(array('[', ']'), array('%5B', '%5D'), add_query_arg($query_string_arr, ''));
}

function wcpt_encode_query_component($value)
{
  if (is_array($value)) {
    foreach ($value as $index => $item) {
      $value[$index] = wcpt_encode_query_component($item);
    }
    return $value;
  }

  return rawurlencode((string) $value);
}

function wcpt_get_archive_query_string($archive, $term_id = '')
{
  if ($archive == 'category') {
    $term = get_term_by('id', $term_id, 'product_cat');
    extract(wcpt_archive_override__get_table_vars($archive, $term->slug));

  } else if ($archive == 'shop') {
    extract(wcpt_archive_override__get_table_vars($archive));

  }

  if (!$wcpt_table_id) {
    return '';
  }

  if (
    $wcpt_table_id == 'custom' &&
    $wcpt_custom_table
  ) {
    $wcpt_table_id = wcpt_extract_id_from_shortcode($wcpt_custom_table);
  }

  if (is_numeric($wcpt_table_id)) {
    $table_data = wcpt_get_table_data();
    $table_id = $table_data['id'];

    $query_string = wcpt_get_table_query_string();
    parse_str(ltrim($query_string, '?'), $params);

    if (isset($params[$table_id . '_product_cat'])) {
      unset($params[$table_id . '_product_cat']);
    }

    if (isset($params[$table_id . '_paged'])) {
      unset($params[$table_id . '_paged']);
    }

    $query_string = '?' . http_build_query($params);

    // from shop
    if (
      empty($params[$table_id . '_from_shop']) &&
      (
        !empty($table_data['query']['sc_attrs']['_archive']) &&
        $table_data['query']['sc_attrs']['_archive'] == 'shop'
      )
    ) {
      $query_string .= '&' . $table_data['id'] . '_from_shop=true';
    }

    return str_replace($table_id . '_', $wcpt_table_id . '_', $query_string);
  }

  return '';

}

function wcpt_extract_id_from_shortcode($shortcode)
{
  $id = '';

  // get id from shortcode
  $arr = array();
  preg_match('/id\s*=\s*[\'"](.*)[\'"]/U', $shortcode, $arr);

  if (!empty($arr[1])) {
    $id = $arr[1];
  }

  // get id from name in shortcode
  if (!$id) {
    preg_match('/name\s*=\s*[\'"](.*)[\'"]/U', $shortcode, $arr);

    if (!empty($arr[1])) {
      $name = $arr[1];
      $id = wcpt_get_table_id_from_name($name);
    }
  }

  return $id;
}


function wcpt_get_grouped_product_price($product = false)
{
  $prices = array(
    'min_price' => 0,
    'max_price' => 0
  );

  if (!$product) {
    global $product;
  }

  $tax_display_mode = get_option('woocommerce_tax_display_shop');
  $child_prices = array();
  $children = array_filter(array_map('wc_get_product', $product->get_children()), 'wc_products_array_filter_visible_grouped');

  foreach ($children as $child) {
    if ('' !== $child->get_price()) {
      // $child_price = 'incl' === $tax_display_mode ? wc_get_price_including_tax( $child ) : wc_get_price_excluding_tax( $child );

      if (apply_filters('wcpt_product_is_on_sale', $child->is_on_sale(), $child)) {
        $child_prices[] = apply_filters('wcpt_product_get_sale_price', $child->get_sale_price(), $child);
      } else {
        $child_prices[] = apply_filters('wcpt_product_get_regular_price', $child->get_price(), $child);
      }
    }
  }

  if (!empty($child_prices)) {
    $min_price = $prices['min_price'] = min($child_prices);
    $max_price = $prices['max_price'] = max($child_prices);
  } else {
    $min_price = '';
    $max_price = '';
  }

  if ('' !== $min_price) {
    $is_free = 0 === $min_price && 0 === $max_price;

    if ($is_free) {
      $prices = apply_filters('woocommerce_grouped_free_price_html', __('Free!', 'woocommerce'), $product);
    }
  } else {
    $prices = apply_filters('woocommerce_grouped_empty_price_html', '', $product);
  }

  return $prices;
}

function wcpt_get_the_browser()
{
  global $wcpt_browser;
  if (!empty($wcpt_browser)) {
    return $wcpt_browser;
  }

  if (strpos($_SERVER['HTTP_USER_AGENT'], 'MSIE') !== false)
    $wcpt_browser = 'Internet explorer';
  elseif (strpos($_SERVER['HTTP_USER_AGENT'], 'Trident') !== false)
    $wcpt_browser = 'Internet explorer';
  elseif (strpos($_SERVER['HTTP_USER_AGENT'], 'Firefox') !== false)
    $wcpt_browser = 'Mozilla Firefox';
  elseif (strpos($_SERVER['HTTP_USER_AGENT'], 'Chrome') !== false)
    $wcpt_browser = 'Google Chrome';
  elseif (strpos($_SERVER['HTTP_USER_AGENT'], 'Opera Mini') !== false)
    $wcpt_browser = "Opera Mini";
  elseif (strpos($_SERVER['HTTP_USER_AGENT'], 'Opera') !== false)
    $wcpt_browser = "Opera";
  elseif (strpos($_SERVER['HTTP_USER_AGENT'], 'Safari') !== false)
    $wcpt_browser = "Safari";
  else
    $wcpt_browser = 'Other';

  return $wcpt_browser;
}

function wcpt_get_shop_table_id()
{
  $shop_table_id = false;

  if (defined('WCPT_PRO')) {
    $shop_vars = wcpt_archive_override__get_table_vars('shop');
    if ($shop_vars['wcpt_table_id'] == 'custom') {
      $shop_table_id = wcpt_extract_id_from_shortcode($shop_vars['wcpt_custom_table']);
    } else {
      $shop_table_id = $shop_vars['wcpt_table_id'];
    }
  }

  return $shop_table_id;
}

// First-paint device guess. JS get_device() then uses viewport width and may refetch.
$wcpt_device = null;

function wcpt_detect_device_from_user_agent($user_agent = null)
{
  if ($user_agent === null) {
    $user_agent = isset($_SERVER['HTTP_USER_AGENT']) ? $_SERVER['HTTP_USER_AGENT'] : '';
  }

  $ua = is_string($user_agent) ? $user_agent : '';

  if ($ua === '') {
    if (
      isset($_SERVER['HTTP_SEC_CH_UA_MOBILE']) &&
      $_SERVER['HTTP_SEC_CH_UA_MOBILE'] === '?1'
    ) {
      return 'phone';
    }

    return 'laptop';
  }

  // iPad UAs also contain "Mobile", so named tablets must be checked first.
  if (preg_match('/iPad|Tablet|PlayBook|Silk|Kindle/i', $ua)) {
    return 'tablet';
  }

  // Opera Mini and similar phone UAs can include Android without "Mobile".
  if (preg_match('/Mobile|iPhone|iPod|webOS|BlackBerry|BB10|IEMobile|Opera Mini|Windows Phone/i', $ua)) {
    return 'phone';
  }

  // Android tablets usually omit "Mobile".
  if (stripos($ua, 'Android') !== false) {
    return 'tablet';
  }

  return 'laptop';
}

function wcpt_get_device()
{
  global $wcpt_device;

  if (defined('DOING_AJAX')) {
    $table_data = wcpt_get_table_data();
    if (!empty($table_data)) {
      $table_id = $table_data['id'];
      if (
        !empty($_REQUEST[$table_id . '_device']) &&
        in_array($_REQUEST[$table_id . '_device'], ['laptop', 'tablet', 'phone'])
      ) {
        return $_REQUEST[$table_id . '_device'];
      }
    }
  }

  if (!empty($wcpt_device)) {
    return $wcpt_device;
  }

  // The viewport is known only in the browser. Remember it so the next full
  // page load can serve that device's cached markup instead of painting the
  // laptop table and then swapping in a loader.
  if (!is_admin() && !empty($_COOKIE['wcpt_device'])) {
    $cookie_device = sanitize_key(wp_unslash($_COOKIE['wcpt_device']));
    if (in_array($cookie_device, array('laptop', 'tablet', 'phone'), true)) {
      $wcpt_device = $cookie_device;
      return $wcpt_device;
    }
  }

  $wcpt_device = wcpt_detect_device_from_user_agent();

  return $wcpt_device;
}