<?php
if (!defined('ABSPATH')) {
  exit;
}

add_action('wcpt_settings_panel_end', 'wcpt_settings_missing_addon_panels', 20);

function wcpt_settings_missing_addon_panels()
{
  foreach (wcpt_settings_addon_catalog() as $addon) {
    if (wcpt_settings_addon_panel_is_registered($addon['panel'])) {
      continue;
    }

    wcpt_settings_missing_addon_panel($addon);
  }
}

function wcpt_settings_addon_panel_is_registered($panel)
{
  return false !== has_action('wcpt_settings_panel_end', $panel);
}

function wcpt_settings_missing_addon_panel($addon)
{
  $url = $addon['url'];
  ?>
  <div class="wcpt-toggle-options wcpt-settings-addon--needed" data-wcpt-anchor="<?php echo esc_attr($addon['anchor']); ?>">
    <div class="wcpt-editor-light-heading wcpt-toggle-label">
      <?php wcpt_icon('lock'); ?>
      <span class="wcpt-settings-addon-title"><?php echo esc_html($addon['heading']); ?></span>
      <span class="wcpt-settings-addon-needed-label">Addon needed</span>
      <a class="wcpt-settings-addon-link" href="<?php echo esc_url($url); ?>" target="_blank" rel="noopener noreferrer"
        title="View the addon page">
        <?php wcpt_icon('external-link'); ?>
      </a>
      <?php wcpt_icon('chevron-down'); ?>
    </div>

    <div class="wcpt-editor-row-option wcpt-settings-addon-help">
      <p><?php echo esc_html($addon['description']); ?></p>
      <p>
        <a href="<?php echo esc_url($url); ?>" target="_blank" rel="noopener noreferrer">View the addon page</a>
      </p>
    </div>
  </div>
  <?php
}

function wcpt_settings_addon_catalog()
{
  return array(
    array(
      'heading' => 'Addon: Add to cart from quantity',
      'anchor' => 'add_to_cart_from_quantity',
      'url' => 'https://pro.wcproducttable.com/downloads/addon-add-to-cart-from-quantity/',
      'description' => 'Shoppers can add a product, change its quantity, or remove it from the cart directly from the quantity field in the table.',
      'panel' => 'wcpt_addon__add_to_cart_from_qty__global_settings_panel',
    ),
    array(
      'heading' => 'Addon: Global term relabel',
      'anchor' => 'global_term_relabel',
      'url' => 'https://pro.wcproducttable.com/downloads/addon-global-term-relabel/',
      'description' => 'Replace category, attribute, tag, and other taxonomy labels in the table and in its filters with your own text, colors, images, icons, and tooltips.',
      'panel' => 'wcpt_addon__global_term_relabel__global_settings_panel',
    ),
    array(
      'heading' => 'Addon: Favorite products list',
      'anchor' => 'favorite_products',
      'url' => 'https://pro.wcproducttable.com/downloads/addon-favorite-products/',
      'description' => 'Shoppers can save products while they browse and come back to that shortlist later. You can show the list on its own page and filter a table down to favorites.',
      'panel' => 'wcpt_addon__favorite_products__global_settings_panel',
    ),
    array(
      'heading' => 'Addon: Grid table view switcher',
      'anchor' => 'grid_table_view_switcher',
      'url' => 'https://pro.wcproducttable.com/downloads/addon-grid-table-view-switcher/',
      'description' => 'Shoppers can switch the same products between the table and a custom grid. You design the grid cells, and either layout can be the default.',
      'panel' => 'wcpt_addon__grid_table_view_switcher__global_settings_panel',
    ),
    array(
      'heading' => 'Addon: Speed Boost Cache',
      'anchor' => 'speed_boost_cache',
      'url' => 'https://pro.wcproducttable.com/downloads/addon-speed-boost-cache/',
      'description' => 'Caches product rows, variations, filter options, and search so a table can be served again without rebuilding it. Tables within the size limit can also be filtered in the browser.',
      'panel' => array('WCPT_SBC_Settings', 'render_panel'),
    ),
    array(
      'heading' => 'Addon: Request a Quote',
      'anchor' => 'request_a_quote',
      'url' => 'https://pro.wcproducttable.com/downloads/addon-request-a-quote/',
      'description' => 'Let shoppers build a quote list from your product tables, then submit a request. Review requests under WooCommerce → Quotes, set prices, email offers, and move paid quotes into Orders automatically.',
      'panel' => array('WCPT\Quote\Settings', 'panel'),
    ),
  );
}
