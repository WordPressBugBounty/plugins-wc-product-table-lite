<?php
// update table data based on current version
// also see: 'global settings for plugin'
add_filter('wcpt_data', 'wcpt_update_table_data', 10, 1);
function wcpt_update_table_data($data)
{
  $category_ids_changed = wcpt_migrate_category_term_ids($data);

  // data up to date
  if (
    !empty($data['version']) &&
    $data['version'] === WCPT_VERSION
  ) {
    // The version gate would otherwise skip tables that are already on this
    // release. Persist the category conversion on its own, once.
    if ($category_ids_changed && !empty($data['id'])) {
      update_post_meta($data['id'], 'wcpt_data', addslashes(json_encode($data)));
    }
    return $data;
  }

  // ensure version number
  if (empty($data['version'])) { // <= 1.9.0
    $data['version'] = '1.8.0';
  }

  // clear older table settings backup data
  wcpt_clear_older_table_settings_backup_data($data['id']);

  // backup current data
  if (!get_post_meta($data['id'], 'wcpt_data_' . $data['version'], true)) {
    update_post_meta($data['id'], 'wcpt_data_' . $data['version'], addslashes(json_encode($data)));
  } else {
    $count = 0;

    while (++$count) {
      $name = 'wcpt_data_' . $data['version'] . '_' . $count;
      if (!get_post_meta($data['id'], $name, true)) {
        update_post_meta($data['id'], $name, addslashes(json_encode($data)));
        break;
      }
    }
  }

  // update to 1.9.0
  if (version_compare($data['version'], '1.9.0', '<')) {

    // nav: search filter
    $searches = wcpt_get_nav_elms_ref('search', $data);

    foreach ($searches as &$search) {
      $search['attributes'] = array();
      if ($search['custom_fields'] && gettype($search['custom_fields']) === 'string') {
        $search['custom_fields'] = array_map('trim', preg_split('/\r\n|\r|\n/', $search['custom_fields']));
      }

      if (gettype($search['target']) === 'string') {
        $target = array();

        if (!empty($search['target'])) {
          foreach (array('title', 'content', 'custom_field') as $field) {
            if (FALSE !== strrpos($search['target'], $field)) {
              $target[] = $field;
            }
          }

        } else {
          $target = array('title', 'content');
        }

        $search['target'] = $target;
      }

    }

  }

  // update to 2.0.0
  if (version_compare($data['version'], '2.0.0', '<')) {
    $attr_elements = wcpt_get_col_elms_ref('attribute', $data);

    foreach ($attr_elements as &$element) {
      if (!empty($element['filter_link_term'])) {
        $element['click_action'] = 'trigger_filter';
        unset($element['filter_link_term']);
      }
    }

    unset($attr_elements);
    unset($element);

  }

  // update to 2.1.0
  if (version_compare($data['version'], '2.1.0', '<')) {

    // ensure date descending
    // -- query
    if (
      !empty($data['query']) &&
      !empty($data['query']['orderby']) &&
      $data['query']['orderby'] === 'date'
    ) {
      $data['query']['order'] = 'DESC';
    }

    // nav sort by element
    $sort_by_elements = wcpt_get_nav_elms_ref('sort_by', $data);
    foreach ($sort_by_elements as &$element) {
      foreach ($element['dropdown_options'] as &$option) {
        if ($option['orderby'] === 'date') {
          $option['order'] === 'DESC';
        }
      }
    }

    unset($sort_by_elements);
    unset($element);

  }

  // update to 2.2.0
  if (version_compare($data['version'], '2.2.0', '<')) {

    // Availability element, adding 'In stock, managed' message
    $av_elements = wcpt_get_col_elms_ref('availability', $data);

    foreach ($av_elements as &$element) {
      if (
        !empty($element['in_stock_message']) &&
        empty($element['in_stock_managed_message'])
      ) {
        $element['in_stock_managed_message'] = $element['in_stock_message'];
      }
    }

    unset($av_elements);
    unset($element);

    // ToolTip style fix (col & nav)
    $tooltip_elements__col = wcpt_get_col_elms_ref(array('tooltip'), $data);
    $tooltip_elements__nav = wcpt_get_nav_elms_ref('tooltip__nav', $data);
    $tooltip_elements = array_merge($tooltip_elements__col, $tooltip_elements__nav);

    foreach ($tooltip_elements as &$element) {
      if (
        !empty($element['style']) &&
        !empty($element['style']['[id] > .wcpt-tooltip-content'])
      ) {
        $element['style']['[id] > .wcpt-tooltip-content-wrapper > .wcpt-tooltip-content'] = $element['style']['[id] > .wcpt-tooltip-content'];
        unset($element['style']['[id] > .wcpt-tooltip-content']);
      }
    }

    unset($tooltip_elements);
    unset($element);

    // Dimension variable_switch property added
    $dimension_elements = wcpt_get_col_elms_ref(array('dimension'), $data);

    foreach ($dimension_elements as &$element) {
      if (!isset($element['variable_switch'])) {
        $element['variable_switch'] = true;
      }
    }

    unset($dimension_elements);
    unset($element);

    // Stock variable_switch property added
    $stock_elements = wcpt_get_col_elms_ref(array('stock'), $data);

    foreach ($stock_elements as &$element) {
      if (!isset($element['variable_switch'])) {
        $element['variable_switch'] = true;
      }
    }

    unset($stock_elements);
    unset($element);

    // Nav filter elms dropdown & row html class changes
    $nav_elements = wcpt_get_nav_elms_ref(false, $data);

    foreach ($nav_elements as &$element) {
      if (
        !in_array(
          $element['type'],
          array(
            'sort_by',
            'results_per_page',
            'category_filter',
            'price_filter',
            'attribute_filter',
            'custom_field_filter',
            'taxonomy_filter',
            'availability_filter',
            'on_sale_filter',
            'rating_filter'
          )
        ) ||
        empty($element['style'])
      ) {
        continue;
      }

      // dropdown heading
      if (!empty($element['style']['[id]'])) {
        $element['style']['.wcpt-navigation:not(.wcpt-left-sidebar) [id].wcpt-dropdown.wcpt-filter > .wcpt-filter-heading'] = $element['style']['[id]'];
        unset($element['style']['[id]']);
      }

      // dropdown menu
      if (!empty($element['style']['[id] > .wcpt-dropdown-menu'])) {
        $element['style']['.wcpt-navigation:not(.wcpt-left-sidebar) [id].wcpt-dropdown.wcpt-filter > .wcpt-dropdown-menu'] = $element['style']['[id] > .wcpt-dropdown-menu'];
        unset($element['style']['[id] > .wcpt-dropdown-menu']);
      }

    }

    unset($nav_elements);
    unset($element);

  }


  // update to 2.5.1
  if (version_compare($data['version'], '2.5.1', '<')) {

    // Title link modified
    $title_elements = wcpt_get_col_elms_ref(array('title'), $data);

    foreach ($title_elements as &$element) {
      if (isset($element['product_link_enabled'])) {
        $element['link'] = 'product_page';
      } else {
        $element['link'] = '';
      }
    }

    unset($title_elements);
    unset($element);

  }

  // update to 3.1.0
  if (version_compare($data['version'], '3.1.0', '<')) {

    // Short description gets 'generate' option
    $short_description_elements = wcpt_get_col_elms_ref(array('short_description'), $data);

    foreach ($short_description_elements as &$element) {
      if (!isset($element['generate'])) {
        $element['generate'] = true;
      }
    }

    unset($short_description_elements);
    unset($element);

    // Product image element 'include_gallery' needs to be 'true'
    $product_image_elements = wcpt_get_col_elms_ref(array('product_image'), $data);

    foreach ($product_image_elements as &$element) {
      if (!isset($element['include_gallery'])) {
        $element['include_gallery'] = true;
      }
    }

    unset($product_image_elements);
    unset($element);
  }

  // update to 4.3.0
  if (version_compare($data['version'], '4.3.0', '<')) {

    $transparent_color = 'rgba(255, 255, 255, 0)';

    $style_data = (!empty($data['style']) && is_array($data['style'])) ? $data['style'] : array();
    foreach (['laptop', 'tablet', 'phone'] as $device) {
      if (!empty($style_data[$device])) {
        foreach (['even', 'odd'] as $string) {
          $row_selector = '[container] tr.wcpt-' . $string . ' > .wcpt-cell';
          if (empty($style_data[$device][$row_selector])) {
            $style_data[$device][$row_selector] = array();
          }
          if (empty($style_data[$device][$row_selector]['background-color'])) {
            $style_data[$device][$row_selector]['background-color'] = $transparent_color;
          }
        }
      }
    }

    $data['style'] = $style_data;
  }

  // update to 4.3.7
  if (version_compare($data['version'], '4.3.7', '<')) {
    $category_filter_elements = wcpt_get_nav_elms_ref('category_filter', $data);
    foreach ($category_filter_elements as &$element) {
      if (isset($element['exclude_terms'])) {
        $element['exclude_children_also'] = true;
      }
    }

    unset($category_filter_elements);
    unset($element);
  }

  // update to 4.5.0
  if (version_compare($data['version'], '4.5.0', '<')) {

    // navigation settings
    // -- default autoScroll
    if (!isset($data['navigation_settings'])) {
      $data['navigation_settings'] = [
        'autoScroll' => ['laptop', 'tablet', 'phone']
      ];
    }

    // -- transfer query v2 options
    if (!isset($data['query_v2'])) {
      $data['query_v2'] = [];
    }

    $transfer_options = [
      'dynamicHideFilters',
      'dynamicRecount',
      'dynamicFiltersLazyLoad',
      'disableAjax',
      'disableUrlUpdate',
      'lazyLoad',
      'noResultsMessage'
    ];

    foreach ($transfer_options as $option) {
      if (isset($data['query_v2'][$option])) {
        $data['navigation_settings'][$option] = $data['query_v2'][$option];
      }

      unset($data['query_v2'][$option]);
    }
  }

  // update to 4.5.5
  if (version_compare($data['version'], '4.5.5', '<')) {

    // attributes set type:global/custom if not set
    $attribute_elements = wcpt_get_col_elms_ref2(array('attribute'), $data);
    foreach ($attribute_elements as &$element) {
      if (!isset($element['attribute_type'])) {

        $attribute_type = 'global';

        if (
          isset($element['attribute_name']) &&
          $element['attribute_name'] == "_custom"
        ) {
          $attribute_type = 'custom';
        }

        $element['attribute_type'] = $attribute_type;
      }
    }

    unset($attribute_elements);
    unset($element);
  }

  // update to 4.7.0
  if (version_compare($data['version'], '4.7.0', '<')) {

    // navigation settings
    $data['navigation_settings']['dynamicFilterTypes'] = ['category', 'attribute', 'favorite', 'onSale', 'availability', 'tag', 'taxonomy', 'brand'];
  }

  // update to 4.7.5
  if (version_compare($data['version'], '4.7.5', '<')) {
    // query v2
    if (!empty($data['query_v2'])) {
      if (!empty($data['query_v2']['attributeRequiredSlugs']) && is_string($data['query_v2']['attributeRequiredSlugs'])) {
        $data['query_v2']['attributeRequiredSlugs'] = array($data['query_v2']['attributeRequiredSlugs']);
      }
    }

    // list separator position
    if (!empty($data['style'])) {
      foreach (['laptop', 'tablet', 'phone'] as $device) {
        if (!empty($data['style'][$device])) {
          if (!empty($data['style'][$device]['[container].wcpt-list-view'])) {
            if (!empty($data['style'][$device]['[container].wcpt-list-view']['_column-separator-position'])) {
              $data['style'][$device]['[container].wcpt-list-view']['_column-separator-position-selection'] = 'custom';
            } else {
              $data['style'][$device]['[container].wcpt-list-view']['_column-separator-position-selection'] = '';
            }
          }
        }
      }

    }
  }

  // update to 4.8.0
  if (version_compare($data['version'], '4.8.0', '<')) {

    // property list layout
    $property_list_elements = wcpt_get_col_elms_ref2(array("multi_property_grid", "property_list"), $data);

    foreach ($property_list_elements as &$element) {

      $element['type'] = 'multi_property_grid';

      // table
      if (!empty($element['table_layout'])) {
        $element['layout'] = 'table';

        // table columns
        if (empty($element['table_columns'])) {
          $element['table_columns'] = 1;
        }

        // even odd row background color
        if (
          !empty($element['style']['[id].wcpt-property-list--table-layout .wcpt-pl-inner .wcpt-pl-row:nth-child(odd)']) &&
          !empty($element['style']['[id].wcpt-property-list--table-layout .wcpt-pl-inner .wcpt-pl-row:nth-child(odd)']['background-color'])
        ) {
          $element['style']['[id].wcpt-property-list--table-layout']['--wcpt-property-list-table-odd-row-background-color'] = $element['style']['[id].wcpt-property-list--table-layout .wcpt-pl-inner .wcpt-pl-row:nth-child(odd)']['background-color'];
          unset($element['style']['[id].wcpt-property-list--table-layout .wcpt-pl-inner .wcpt-pl-row:nth-child(odd)']);
        }
        if (
          !empty($element['style']['[id].wcpt-property-list--table-layout .wcpt-pl-inner .wcpt-pl-row:nth-child(even)']) &&
          !empty($element['style']['[id].wcpt-property-list--table-layout .wcpt-pl-inner .wcpt-pl-row:nth-child(even)']['background-color'])
        ) {
          $element['style']['[id].wcpt-property-list--table-layout']['--wcpt-property-list-table-even-row-background-color'] = $element['style']['[id].wcpt-property-list--table-layout .wcpt-pl-inner .wcpt-pl-row:nth-child(even)']['background-color'];
          unset($element['style']['[id].wcpt-property-list--table-layout .wcpt-pl-inner .wcpt-pl-row:nth-child(even)']);
        }

        // column layout
      } else if (empty($element['label_above_value_enabled'])) {
        $element['layout'] = 'column';

        if (!empty($element['columns'])) {
          $element['column_columns'] = $element['columns'];
        }

        // gap between name and value
        if (
          !empty($element['style'])
          && !empty($element['style']['[id] .wcpt-property-value'])
          && !empty($element['style']['[id] .wcpt-property-value']['margin-left'])
        ) {
          $element['style']['[id].wcpt-property-list--column-layout']['--wcpt-property-list-column-gap-between-name-and-value'] = $element['style']['[id] .wcpt-property-value']['margin-left'];
          unset($element['style']['[id] .wcpt-property-value']['margin-left']);
        }

        // default: grid layout
      } else {
        $element['layout'] = 'grid';
        if (!empty($element['columns'])) {
          $element['grid_columns'] = $element['columns'];
        }

        $element['full_width'] = true;

        // name font size and weight
        if (
          empty($element['style']['[id] .wcpt-property-name'])
        ) {
          $element['style']['[id] .wcpt-property-name'] = [];
        }
        if (empty($element['style']['[id] .wcpt-property-name']['font-size'])) {
          $element['style']['[id] .wcpt-property-name']['font-size'] = '1em';
        }
        if (empty($element['style']['[id] .wcpt-property-name']['font-weight'])) {
          $element['style']['[id] .wcpt-property-name']['font-weight'] = 'normal';
        }

        // gap between name and value
        if (
          !empty($element['style']['[id] .wcpt-property-value'])
          && !empty($element['style']['[id] .wcpt-property-value']['margin-top'])
        ) {
          $element['style']['[id].wcpt-property-list--grid-layout']['--wcpt-property-list-grid-gap-between-name-and-value'] = $element['style']['[id] .wcpt-property-value']['margin-top'];
          unset($element['style']['[id] .wcpt-property-value']['margin-top']);
        }
      }

      // border and padding
      if (
        $element['layout'] !== 'table' &&
        !empty($element['style']['[id]'])
      ) {
        if (!empty($element['style']['[id]']['border-width'])) {
          $element[$element['layout'] . '_border_and_padding'] = true;
        } else if (
          !empty($element['style']['[id]']['padding-top']) ||
          !empty($element['style']['[id]']['padding-right']) ||
          !empty($element['style']['[id]']['padding-bottom']) ||
          !empty($element['style']['[id]']['padding-left'])
        ) {
          $element[$element['layout'] . '_border_and_padding'] = true;
          $element['style']['[id]']['border-width'] = '0px';
        }
      }

      // container styles (matching _property_list_common.php layout container options)
      $arr = [
        'background-color' => '--wcpt-property-list-' . $element['layout'] . '-background-color',
        'border-width' => '--wcpt-property-list-' . $element['layout'] . '-border-width',
        'border-style' => '--wcpt-property-list-' . $element['layout'] . '-border-style',
        'border-color' => '--wcpt-property-list-' . $element['layout'] . '-border-color',
        'border-radius' => '--wcpt-property-list-' . $element['layout'] . '-border-radius',
        'padding-top' => '--wcpt-property-list-' . $element['layout'] . '-padding-top',
        'padding-right' => '--wcpt-property-list-' . $element['layout'] . '-padding-right',
        'padding-bottom' => '--wcpt-property-list-' . $element['layout'] . '-padding-bottom',
        'padding-left' => '--wcpt-property-list-' . $element['layout'] . '-padding-left',
        'margin-top' => '--wcpt-property-list-' . $element['layout'] . '-gap-above',
        'margin-bottom' => '--wcpt-property-list-' . $element['layout'] . '-gap-below',
        'width' => 'width',
      ];

      // container style transfer logic
      if (!empty($element['style']['[id]'])) {
        foreach ($arr as $oldKey => $cssVar) {
          if (!empty($element['style']['[id]'][$oldKey])) {
            $element['style']['[id].wcpt-property-list--' . $element['layout'] . '-layout'][$cssVar] = $element['style']['[id]'][$oldKey];
            unset($element['style']['[id]'][$oldKey]);
          }
        }
      }

      // full width
      $element['column_full_width'] = false;
      $element['grid_full_width'] = true;
      $element['table_full_width'] = false;

      // name styles
      if (!empty($element['style']['[id] .wcpt-property-name'])) {
        $name_transform = array(
          'font-size' => '--wcpt-property-list-' . $element['layout'] . '-property-name-font-size',
          'color' => '--wcpt-property-list-' . $element['layout'] . '-property-name-text-color',
          'font-weight' => '--wcpt-property-list-' . $element['layout'] . '-property-name-font-weight',
        );
        foreach ($name_transform as $prop_name => $css_var) {
          if (!empty($element['style']['[id] .wcpt-property-name'][$prop_name])) {
            $element['style']['[id].wcpt-property-list--' . $element['layout'] . '-layout'][$css_var] = $element['style']['[id] .wcpt-property-name'][$prop_name];
          }
        }
        unset($element['style']['[id] .wcpt-property-name']);
      }

      // name - icon styles
      if (!empty($element['style']['[id] .wcpt-property-name .wcpt-icon'])) {
        $layout = $element['layout'];
        $iconStyle = $element['style']['[id] .wcpt-property-name .wcpt-icon'];
        $icon_mapping = array(
          'font-size' => '--wcpt-property-list-' . $layout . '-property-name-icon-size',
          'stroke-width' => '--wcpt-property-list-' . $layout . '-property-name-icon-stroke-thickness',
          'color' => '--wcpt-property-list-' . $layout . '-property-name-icon-color',
          'fill' => '--wcpt-property-list-' . $layout . '-property-name-icon-fill-color',
        );
        foreach ($icon_mapping as $oldKey => $css_var) {
          if (!empty($iconStyle[$oldKey])) {
            $element['style']['[id].wcpt-property-list--' . $layout . '-layout'][$css_var] = $iconStyle[$oldKey];
          }
        }
        unset($element['style']['[id] .wcpt-property-name .wcpt-icon']);
      }

      // value styles
      if (!empty($element['style']['[id] .wcpt-property-value'])) {
        $value_transform = array(
          'font-size' => '--wcpt-property-list-' . $element['layout'] . '-property-value-font-size',
          'color' => '--wcpt-property-list-' . $element['layout'] . '-property-value-text-color',
          'font-weight' => '--wcpt-property-list-' . $element['layout'] . '-property-value-font-weight',
          'background-color' => '--wcpt-property-list-' . $element['layout'] . '-property-value-background-color',
        );

        foreach ($value_transform as $prop_name => $css_var) {
          if (!empty($element['style']['[id] .wcpt-property-value'][$prop_name])) {
            $element['style']['[id].wcpt-property-list--' . $element['layout'] . '-layout'][$css_var] = $element['style']['[id] .wcpt-property-value'][$prop_name];
          }
        }

        unset($element['style']['[id] .wcpt-property-value']);
      }

      // toggle button styles
      if (!empty($element['style']['[id] .wcpt-tg-trigger'])) {

        $value_transform = array(
          'font-size' => '--wcpt-property-list-toggle-button-font-size',
          'color' => '--wcpt-property-list-toggle-button-text-color',
          'font-weight' => '--wcpt-property-list-toggle-button-font-weight',
          'margin-top' => '--wcpt-property-list-toggle-button-gap-above',
        );

        foreach ($value_transform as $prop_name => $css_var) {
          if (!empty($element['style']['[id] .wcpt-tg-trigger'][$prop_name])) {
            $element['style']['[id] .wcpt-tg-trigger'][$css_var] = $element['style']['[id] .wcpt-tg-trigger'][$prop_name];
            unset($element['style']['[id] .wcpt-tg-trigger'][$prop_name]);
          }
        }

      }

      // toggle button icon styles
      if (!empty($element['style']['[id] .wcpt-tg-trigger .wcpt-icon'])) {
        $value_transform = array(
          'font-size' => '--wcpt-property-list-toggle-button-icon-size',
          'color' => '--wcpt-property-list-toggle-button-icon-color',
          'stroke-width' => '--wcpt-property-list-toggle-button-icon-stroke-thickness',
        );
        foreach ($value_transform as $prop_name => $css_var) {
          if (!empty($element['style']['[id] .wcpt-tg-trigger .wcpt-icon'][$prop_name])) {
            $element['style']['[id] .wcpt-tg-trigger .wcpt-icon'][$css_var] = $element['style']['[id] .wcpt-tg-trigger .wcpt-icon'][$prop_name];
            unset($element['style']['[id] .wcpt-tg-trigger .wcpt-icon'][$prop_name]);
          }
        }
      }

    }
    unset($property_list_elements);
    unset($element);

    // content element
    $content_elements = wcpt_get_col_elms_ref2(array("content", "excerpt", "short_description"), $data);
    foreach ($content_elements as &$element) {
      $element['limit_by'] = false;

      if (!empty($element['limit'])) {
        $element['limit_by'] = 'words';
      }
    }
    unset($content_elements);
    unset($element);
  }

  // update to 4.9.0
  if (version_compare($data['version'], '4.9.0', '<')) {

    // navigation - pagination settings
    if (!isset($data['navigation_settings']['paginationShowPrevNextIcons'])) {
      $data['navigation_settings']['paginationShowPrevNextIcons'] = true;
    }
    if (!isset($data['navigation_settings']['paginationShowFirstLastIcons'])) {
      $data['navigation_settings']['paginationShowFirstLastIcons'] = true;
    }
    if (!isset($data['navigation_settings']['paginationShowFirstLastNumbers'])) {
      $data['navigation_settings']['paginationShowFirstLastNumbers'] = true;
    }

    // navigation - clear filters - border and padding
    $clear_filters = wcpt_get_nav_elms_ref('clear_filters', $data);
    foreach ($clear_filters as &$clear_filter) {
      if (empty($clear_filter['border_and_padding'])) {
        $clear_filter['border_and_padding'] = false;
      }
    }
    unset($clear_filters);
    unset($clear_filter);

    // keep legacy word-break behaviour on phones
    if (empty($data['style']) || !is_array($data['style'])) {
      $data['style'] = array();
    }

    if (empty($data['style']['phone'])) {
      $data['style']['phone'] = array();
    }

    if (empty($data['style']['phone']['[container]'])) {
      $data['style']['phone']['[container]'] = array();
    }

    if (!empty($data['style']['phone']['[container]']['word-break'])) {
      $data['style']['phone']['[container]']['word-break'] = "break-word";
    }
  }

  // update to 5.4.1 — column heading Sorting / Tooltip tab settings
  if (version_compare($data['version'], '5.4.1', '<')) {
    wcpt_update__ensure_column_heading_facilities($data);
  }

  // update to 5.4.2 — stable attribute column generator settings
  if (version_compare($data['version'], '5.4.2', '<')) {
    wcpt_update__attribute_column_generator_settings($data);
  }

  // update to 5.7.3 — availability filter stays on the classic single checkbox
  // unless options_mode was saved explicitly (new filters default to all_three)
  if (version_compare($data['version'], '5.7.3', '<')) {
    wcpt_update__availability_filter_options_mode($data);
  }

  $data['version'] = WCPT_VERSION;
  $data['timestamp'] = time();

  // update meta
  update_post_meta($data['id'], 'wcpt_data', addslashes(json_encode($data)));

  return $data;
}

/**
 * Decide what one stored category number is.
 *
 * converted: it is a taxonomy ID and not some other category's term ID.
 * unchanged: it is already a term ID, or the two IDs are the same number.
 * ambiguous: it is one category's term ID and a different category's taxonomy ID.
 * unresolved: it matches no product category.
 *
 * @param mixed $id
 * @return array{status:string,id:int}
 */
function wcpt_classify_category_id($id)
{
  $original = (int) $id;
  if ($original < 1) {
    return array(
      'status' => 'unresolved',
      'id' => $original,
    );
  }

  $from_taxonomy = get_term_by('term_taxonomy_id', $original, 'product_cat');
  $from_term = get_term_by('id', $original, 'product_cat');
  $taxonomy_term_id = ($from_taxonomy && !is_wp_error($from_taxonomy)) ? (int) $from_taxonomy->term_id : 0;
  $term_id = ($from_term && !is_wp_error($from_term)) ? (int) $from_term->term_id : 0;

  if ($taxonomy_term_id && $term_id && $taxonomy_term_id !== $term_id) {
    return array(
      'status' => 'ambiguous',
      'id' => $original,
    );
  }

  if ($taxonomy_term_id && !$term_id) {
    return array(
      'status' => 'converted',
      'id' => $taxonomy_term_id,
    );
  }

  if ($term_id) {
    return array(
      'status' => 'unchanged',
      'id' => $term_id,
    );
  }

  return array(
    'status' => 'unresolved',
    'id' => $original,
  );
}

/**
 * Convert one stored category list to term IDs.
 * An ambiguous ID leaves the whole list untouched.
 *
 * @param mixed $value
 * @return array{value:mixed,changed:bool,ambiguous:bool,unresolved:array}
 */
function wcpt_migrate_category_id_list($value)
{
  $result = array(
    'value' => $value,
    'changed' => false,
    'ambiguous' => false,
    'unresolved' => array(),
  );

  $shape = 'empty';
  $ids = array();
  if (is_array($value)) {
    $shape = 'array';
    $ids = $value;
  } else if (is_string($value) && trim($value) !== '') {
    $shape = 'string';
    $ids = array_map('trim', explode(',', $value));
  }

  if (!$ids) {
    return $result;
  }

  $keep_strings = !is_int(reset($ids)) && !is_float(reset($ids));
  $converted = array();
  $ambiguous = array();

  foreach ($ids as $id) {
    if ($id === '' || $id === null) {
      continue;
    }
    $classified = wcpt_classify_category_id($id);
    if ($classified['status'] === 'ambiguous') {
      $ambiguous[] = (int) $id;
      continue;
    }
    if ($classified['status'] === 'unresolved') {
      $result['unresolved'][] = (int) $id;
    }
    $converted[] = $keep_strings ? (string) $classified['id'] : (int) $classified['id'];
  }

  if ($ambiguous) {
    $result['ambiguous'] = true;
    $result['unresolved'] = array();
    return $result;
  }

  if ($shape === 'array') {
    $result['value'] = $converted;
  } else if ($shape === 'string') {
    $result['value'] = implode(',', $converted);
  }
  $result['changed'] = $result['value'] !== $value;

  return $result;
}

/**
 * Convert stored category selections from taxonomy IDs to term IDs.
 * Runs once per table. Returns true when wcpt_data should be saved.
 *
 * @param array $data
 * @return bool
 */
function wcpt_migrate_category_term_ids(&$data)
{
  if (empty($data['id']) || empty($data['query']) || !is_array($data['query'])) {
    return false;
  }

  if (!empty($data['query']['category_id_type'])) {
    return false;
  }

  $table_id = (int) $data['id'];
  if (!get_post_meta($table_id, '_wcpt_category_id_backup', true)) {
    update_post_meta($table_id, '_wcpt_category_id_backup', addslashes(json_encode($data)));
  }

  $ambiguous = false;
  $categories_changed = false;
  $unresolved = array();

  if (array_key_exists('category', $data['query'])) {
    $category = wcpt_migrate_category_id_list($data['query']['category']);
    if ($category['ambiguous']) {
      $ambiguous = true;
    } else {
      $data['query']['category'] = $category['value'];
      $categories_changed = $categories_changed || $category['changed'];
      $unresolved = array_merge($unresolved, $category['unresolved']);
    }
  }

  if (!empty($data['query_v2']) && is_array($data['query_v2']) && array_key_exists('categoryIds', $data['query_v2'])) {
    $category_ids = wcpt_migrate_category_id_list($data['query_v2']['categoryIds']);
    if ($category_ids['ambiguous']) {
      $ambiguous = true;
    } else {
      $data['query_v2']['categoryIds'] = $category_ids['value'];
      $categories_changed = $categories_changed || $category_ids['changed'];
      $unresolved = array_merge($unresolved, $category_ids['unresolved']);
    }
  }

  if ($categories_changed) {
    wcpt_invalidate_table_cache_after_category_migration($table_id);
  }

  $data['query']['category_id_type'] = $ambiguous ? 'ambiguous' : 'term_id';

  $flagged = get_option('wcpt_category_id_ambiguous_tables', array());
  if (!is_array($flagged)) {
    $flagged = array();
  }
  if ($ambiguous) {
    $flagged[$table_id] = get_the_title($table_id);
  } else {
    unset($flagged[$table_id]);
  }
  update_option('wcpt_category_id_ambiguous_tables', $flagged, false);

  $unresolved = array_values(array_unique(array_filter($unresolved)));
  if ($unresolved) {
    error_log(sprintf(
      'WCPT category ID migration: table %d has category IDs that do not match a product category: %s',
      $table_id,
      implode(', ', $unresolved)
    ));
  }

  return true;
}

/**
 * Drop stored rows and instant-filter snapshots for a table whose categories changed.
 * The same version bump a table save uses, so caches built with the old IDs are not served.
 *
 * @param int $table_id
 */
function wcpt_invalidate_table_cache_after_category_migration($table_id)
{
  $table_id = (int) $table_id;
  if ($table_id < 1) {
    return;
  }

  if (class_exists('WCPT_SBC_Row_Cache')) {
    WCPT_SBC_Row_Cache::maybe_invalidate_table_rows($table_id);
    return;
  }

  $version = (int) get_post_meta($table_id, '_wcpt_table_cache_version', true);
  update_post_meta($table_id, '_wcpt_table_cache_version', $version + 1);
}

add_action('admin_init', 'wcpt_scan_category_term_ids');
function wcpt_scan_category_term_ids()
{
  if (wp_doing_ajax() || !current_user_can('edit_wc_product_tables')) {
    return;
  }

  $state = get_option('wcpt_category_id_migration_scan', array());
  if (!is_array($state)) {
    $state = array();
  }
  if (!empty($state['done'])) {
    return;
  }

  $offset = isset($state['offset']) ? (int) $state['offset'] : 0;
  $ids = get_posts(array(
    'post_type' => 'wc_product_table',
    'post_status' => 'any',
    'posts_per_page' => 10,
    'offset' => $offset,
    'orderby' => 'ID',
    'order' => 'ASC',
    'fields' => 'ids',
  ));

  foreach ($ids as $table_id) {
    wcpt_get_table_data((int) $table_id, 'edit');
  }

  update_option('wcpt_category_id_migration_scan', array(
    'done' => count($ids) < 10,
    'offset' => $offset + count($ids),
  ), false);
}

add_action('admin_notices', 'wcpt_category_id_migration_notice');
function wcpt_category_id_migration_notice()
{
  if (!current_user_can('edit_wc_product_tables')) {
    return;
  }

  $screen = function_exists('get_current_screen') ? get_current_screen() : null;
  if (!$screen || (strpos((string) $screen->id, 'wc_product_table') === false && $screen->post_type !== 'wc_product_table')) {
    return;
  }

  $flagged = get_option('wcpt_category_id_ambiguous_tables', array());
  if (!is_array($flagged) || !$flagged) {
    return;
  }

  $signature = md5(implode(',', array_map('intval', array_keys($flagged))));
  $user_id = get_current_user_id();
  if (isset($_GET['wcpt_dismiss_category_id_notice']) && isset($_GET['_wpnonce']) && wp_verify_nonce(sanitize_text_field(wp_unslash($_GET['_wpnonce'])), 'wcpt_dismiss_category_id_notice')) {
    update_user_meta($user_id, 'wcpt_category_id_notice_dismissed', $signature);
    return;
  }
  if (get_user_meta($user_id, 'wcpt_category_id_notice_dismissed', true) === $signature) {
    return;
  }

  $links = array();
  foreach ($flagged as $table_id => $title) {
    $table_id = (int) $table_id;
    $label = is_string($title) && $title !== '' ? $title : ('Table ' . $table_id);
    $url = admin_url('edit.php?post_type=wc_product_table&page=wcpt-edit&post_id=' . $table_id);
    $links[] = '<a href="' . esc_url($url) . '">' . esc_html($label) . '</a>';
  }

  $dismiss_url = wp_nonce_url(add_query_arg('wcpt_dismiss_category_id_notice', '1'), 'wcpt_dismiss_category_id_notice');

  echo '<div class="notice notice-warning"><p>';
  echo esc_html__('The category selection on these product tables was left unchanged. A saved category ID matches two different categories, so it was not converted. Open each table and select the categories again before saving:', 'wc-product-table');
  echo ' ' . implode(', ', $links) . '. ';
  echo '<a href="' . esc_url($dismiss_url) . '">' . esc_html__('Dismiss', 'wc-product-table') . '</a>';
  echo '</p></div>';
}

// returns references for specific nav filter type(s) - supports string or array, does not consider responsive navigation
function wcpt_get_nav_elms_ref($type = false, &$data = false)
{
  if (!$data) {
    $data = wcpt_get_table_data();
  }

  $elements = array();

  if (
    !isset($data['navigation']) ||
    !isset($data['navigation']['laptop'])
  ) {
    return $elements;
  }

  // Normalize $type to array if it's provided and not already an array
  $types = false;
  if ($type !== false) {
    $types = is_array($type) ? $type : array($type);
  }

  // laptop navigation
  $laptop_navigation =& $data['navigation']['laptop'];
  $rows = array(); // single block editor row

  if (
    !empty($laptop_navigation['left_sidebar']) &&
    !empty($laptop_navigation['left_sidebar'][0])
  ) {
    $rows[] = &$laptop_navigation['left_sidebar'][0]; // single block editor row
  }

  foreach ($laptop_navigation['header']['rows'] as &$header_row) {
    foreach ($header_row['columns'] as &$column) {
      if (is_array($column['template'])) {
        $rows[] =& $column['template'][0]; // append header block editor rows
      }
    }
  }

  // responsive navigation - include phone rows
  if (isset($data['navigation']['phone']) && is_array($data['navigation']['phone'])) {
    foreach ($data['navigation']['phone'] as &$phone_row) {
      $rows[] =& $phone_row;
    }
  }

  // iterate combined rows from sidebar and header
  foreach ($rows as &$row) {
    if (!empty($row['elements'])) {
      foreach ($row['elements'] as &$element) {
        if (
          $types !== false &&
          (!isset($element['type']) || !in_array($element['type'], $types))
        ) {
          continue;
        }

        $elements[] =& $element;
      }
    }
  }

  return $elements;
}

// returns references for column elements of a type 
function wcpt_get_col_elms_ref($types, &$data)
{
  if (!$types)
    return false;

  if (!is_array($types))
    $types = array($types);

  $elements = array();
  if (empty($data['columns']) || !is_array($data['columns'])) {
    return $elements;
  }

  foreach ($data['columns'] as &$device) {
    if (empty($device) || !is_array($device)) {
      continue;
    }

    foreach ($device as &$column) {
      // Legacy tables store columns as a flat list of fields, not
      // device → column → cell.template. Skip anything that is not that shape.
      if (
        !is_array($column) ||
        empty($column['cell']) ||
        !is_array($column['cell']) ||
        empty($column['cell']['template']) ||
        !is_array($column['cell']['template'])
      ) {
        continue;
      }

      foreach ($column['cell']['template'] as &$template_row) {
        if (empty($template_row['elements']) || !is_array($template_row['elements'])) {
          continue;
        }

        foreach ($template_row['elements'] as &$element) {
          if (!is_array($element) || empty($element['type']) || !in_array($element['type'], $types)) {
            continue;
          }

          $elements[] =& $element;
        }
        unset($element);
      }
      unset($template_row);
    }
    unset($column);
  }
  unset($device);

  return $elements;
}

function wcpt_get_col_elms_ref2($types, &$data)
{
  if (!$types)
    return false;

  if (!is_array($types))
    $types = array($types);

  $elements = array();

  // Recursive function to search through nested elements
  $search_elements = function (&$data, &$elements) use (&$search_elements, $types) {
    if (!is_array($data)) {
      return;
    }

    foreach ($data as $key => &$value) {
      // If this is an element with a 'type' property, check if it matches our search
      if (is_array($value) && isset($value['type']) && in_array($value['type'], $types)) {
        $elements[] =& $value;
      }

      // Recursively search through arrays and objects
      if (is_array($value)) {
        $search_elements($value, $elements);
      }
    }
  };

  // Start the recursive search from the columns data
  if (!empty($data['columns'])) {
    foreach ($data['columns'] as &$device) {
      if (empty($device)) {
        continue;
      }
      $search_elements($device, $elements);
    }
  }

  // Also search through grid > cell_template if they exist
  if (!empty($data['grid']['cell_template']) && is_array($data['grid']['cell_template'])) {
    $search_elements($data['grid']['cell_template'], $elements);
  }

  return $elements;
}

// global settings for plugin
function wcpt_update_settings_data()
{
  $data = json_decode(stripslashes(get_option('wcpt_settings', '')), true);

  // ensure version number
  // version was not stored in settings before 1.9.0
  if (empty($data['version'])) {
    $data['version'] = '1.8.0';
  }

  // skip update
  if (
    !empty($data['version']) &&
    $data['version'] === WCPT_VERSION
  ) {
    return FALSE;
  }

  // clear older global settings backup data
  wcpt_clear_older_global_settings_backup_data();

  // backup current data
  if (!get_option('wcpt_settings_' . $data['version'])) {
    update_option('wcpt_settings_' . $data['version'], addslashes(json_encode($data)), false);
  } else {
    $count = 0;

    while (++$count) {
      $name = 'wcpt_settings_' . $data['version'] . '_' . $count;
      if (!get_option($name)) {
        update_option($name, addslashes(json_encode($data)), false);
        break;
      }
    }
  }

  // update to 1.9.0
  if (version_compare($data['version'], '1.9.0', '<')) {

    // provide search settings exists
    if (empty($data['search'])) {
      $data['search'] = $GLOBALS['WCPT_SEARCH_DATA'];
    }

  }

  // update to 2.0.0
  if (version_compare($data['version'], '2.0.0', '<')) {

    // provide search settings exists (repeated from 1.9.0)
    if (empty($data['search'])) {
      $data['search'] = $GLOBALS['WCPT_SEARCH_DATA'];
    }

    // search override settings
    if (empty($data['search']['override_settings'])) {
      $data['search']['override_settings'] = array(
        'target' => array('title', 'content')
      );
    }

    // checkbox trigger
    if (empty($data['checkbox_trigger'])) {
      $data['checkbox_trigger'] = $GLOBALS['WCPT_CHECKBOX_TRIGGER_DATA'];
    }

  }

  // update to 2.3.0
  if (version_compare($data['version'], '2.3.0', '<')) {

    // ensure sessions table is regularly trimmed 
    if (!wp_get_scheduled_event('wcpt_cleanup_sessions')) {
      wp_schedule_event(time() + (6 * HOUR_IN_SECONDS), 'twicedaily', 'wcpt_cleanup_sessions');
    }

  }

  // update to 3.8.0
  if (version_compare($data['version'], '3.8.0', '<')) {

    // new license key store
    if (!isset($data['pro_license'])) {
      $data['pro_license'] = array();
    }

    $modules = array(
      array(
        "name" => "Woocommerce Product Table PRO",
        "modelKey" => "",
        "itemId" => 10,
      ),
      array(
        "name" => "Addon: Add to cart from quantity",
        "modelKey" => "wcpt-addon-add-to-cart-from-quantity",
        "itemId" => 26568,
      ),
      array(
        "name" => "Addon: Global term relabel",
        "modelKey" => "wcpt-addon-global-term-relabel",
        "itemId" => 26566,
      ),
      array(
        "name" => "Addon: Favorite products",
        "modelKey" => "wcpt-addon-favorite-products",
        "itemId" => 32594,
      ),
      array(
        "name" => "Addon: Grid table view switcher",
        "modelKey" => "wcpt-addon-grid-table-view-switcher",
        "itemId" => 30572,
      )
    );

    $modules = array_map(function ($module) use ($data) {
      if (empty($module['modelKey'])) {
        $pro_license = !empty($data['pro_license']) ? $data['pro_license'] : array();
        $module['licenseKey'] = empty($pro_license['key']) ? "" : $pro_license['key'];
        $module['status'] = empty($pro_license['status']) ? "" : $pro_license['status'];
      } else {

        if (
          !empty($data['pro_license']['addon']) &&
          !empty($data['pro_license']['addon'][$module['modelKey']])
        ) {
          $addon_license = $data['pro_license']['addon'][$module['modelKey']];

          $module['licenseKey'] = empty($addon_license['key']) ? "" : $addon_license['key'];
          $module['status'] = empty($addon_license['status']) ? "" : $addon_license['status'];
        }

      }

      unset($module['modelKey']);

      return $module;

    }, $modules);

    $data['pro_license_v2'] = $modules;

  }

  // update to 4.8.0
  if (version_compare($data['version'], '4.8.0', '<')) {
    // Fix property list conversion logic
    $theme = get_option('wcpt_theme_customizer');
    if (!empty($theme) && is_array($theme)) {
      $transform = array(
        'wcpt_property_name_margin_bottom' => array('wcpt_property_list_grid_gap_between_name_and_value'),
        'wcpt_property_cell_margin_vertical' => array(
          'wcpt_property_list_grid_gap_between_rows',
          'wcpt_property_list_column_gap_between_rows'
        ),
        'wcpt_property_name_font_weight' => array(
          'wcpt_property_list_table_property_name_font_weight',
          'wcpt_property_list_grid_property_name_font_weight',
          'wcpt_property_list_column_property_name_font_weight'
        ),
        'wcpt_property_name_font_size' => array(
          'wcpt_property_list_table_property_name_font_size',
          'wcpt_property_list_grid_property_name_font_size',
          'wcpt_property_list_column_property_name_font_size'
        ),
        'wcpt_property_name_text_color' => array(
          'wcpt_property_list_table_property_name_text_color',
          'wcpt_property_list_grid_property_name_text_color',
          'wcpt_property_list_column_property_name_text_color'
        ),
        'wcpt_property_value_font_weight' => array(
          'wcpt_property_list_table_property_value_font_weight',
          'wcpt_property_list_grid_property_value_font_weight',
          'wcpt_property_list_column_property_value_font_weight'
        ),
        'wcpt_property_value_font_size' => array(
          'wcpt_property_list_table_property_value_font_size',
          'wcpt_property_list_grid_property_value_font_size',
          'wcpt_property_list_column_property_value_font_size'
        ),
        'wcpt_property_value_text_color' => array(
          'wcpt_property_list_table_property_value_text_color',
          'wcpt_property_list_grid_property_value_text_color',
          'wcpt_property_list_column_property_value_text_color'
        ),
      );

      foreach ($transform as $oldKey => $newKeys) {
        if (!empty($theme[$oldKey])) {
          if (!is_array($newKeys)) {
            $newKeys = array($newKeys);
          }
          foreach ($newKeys as $newKey) {
            $theme[$newKey] = $theme[$oldKey];
          }
          unset($theme[$oldKey]);
        }
      }
      update_option('wcpt_theme_customizer', $theme, false);
    }
  }

  // collapse archive override automatic/manual into on
  if (
    !empty($data['archive_override']['override_method']) &&
    in_array($data['archive_override']['override_method'], array('automatic', 'manual'), true)
  ) {
    $data['archive_override']['override_method'] = 'on';
  }

  // update to 5.8.6 — seed readable filter URL settings (PRO)
  if (
    defined('WCPT_PRO') &&
    version_compare($data['version'], '5.8.6', '<')
  ) {
    if (empty($data['filter_urls']) || !is_array($data['filter_urls'])) {
      $filter_url_defaults = function_exists('wcpt_readable_urls_defaults')
        ? wcpt_readable_urls_defaults()
        : array(
          'enabled' => 'enabled',
          'multi_format' => 'repeat',
          'aliases' => '',
          'prefix_mode' => 'when_multiple',
          'include_sort' => 'on',
          'legacy' => 'tidy',
        );

      // Existing installs stay off until the merchant enables the facility.
      // Fresh installs already get enabled via wcpt_ensure_default_settings().
      $data['filter_urls'] = array_merge(
        $filter_url_defaults,
        array('enabled' => 'disabled')
      );
    }
  }

  $data['version'] = WCPT_VERSION;
  $data['timestamp'] = time();

  // update meta
  update_option('wcpt_settings', addslashes(json_encode($data)), false);

  return $data;
}

/**
 * Ensure each column heading has Sorting / Tooltip facility objects.
 */
function wcpt_update__ensure_column_heading_facilities(&$data)
{
  if (empty($data['columns']) || !is_array($data['columns'])) {
    return;
  }

  foreach ($data['columns'] as &$device_columns) {
    if (empty($device_columns) || !is_array($device_columns)) {
      continue;
    }

    foreach ($device_columns as &$column) {
      if (empty($column['heading']) || !is_array($column['heading'])) {
        continue;
      }

      if (empty($column['heading']['sorting']) || !is_array($column['heading']['sorting'])) {
        $column['heading']['sorting'] = array();
      }
      $column['heading']['sorting'] = array_replace_recursive(
        array(
          'enabled' => false,
          'orderby' => 'title',
          'meta_key' => '',
          'style' => array(),
          'id' => wcpt_unique_id(),
        ),
        $column['heading']['sorting']
      );
      if (empty($column['heading']['sorting']['id'])) {
        $column['heading']['sorting']['id'] = wcpt_unique_id();
      }

      if (empty($column['heading']['tooltip']) || !is_array($column['heading']['tooltip'])) {
        $column['heading']['tooltip'] = array();
      }
      $column['heading']['tooltip'] = array_replace_recursive(
        array(
          'enabled' => false,
          'label' => array(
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
          ),
          'content' => 'This content will appear when the tooltip label is hovered.',
          'hover_permitted' => true,
          'trigger' => 'hover',
          'style' => array(),
          'condition' => array(),
          'id' => wcpt_unique_id(),
        ),
        $column['heading']['tooltip']
      );
      if (empty($column['heading']['tooltip']['id'])) {
        $column['heading']['tooltip']['id'] = wcpt_unique_id();
      }
    }
    unset($column);
  }
  unset($device_columns);
}

/**
 * Migrate attribute column generator settings to stable auto/custom model.
 */
function wcpt_update__attribute_column_generator_settings(&$data)
{
  if (empty($data['columns']) || !is_array($data['columns'])) {
    return;
  }

  foreach ($data['columns'] as &$device_columns) {
    if (empty($device_columns) || !is_array($device_columns)) {
      continue;
    }

    foreach ($device_columns as &$column) {
      if (
        empty($column['type']) ||
        $column['type'] !== 'attribute_column_generator' ||
        empty($column['generator_settings']) ||
        !is_array($column['generator_settings'])
      ) {
        continue;
      }

      $settings =& $column['generator_settings'];

      $legacy_attribute_criteria = !empty($settings['attribute_criteria'])
        ? $settings['attribute_criteria']
        : '';

      if (empty($settings['attribute_source'])) {
        $settings['attribute_source'] = ($legacy_attribute_criteria === 'custom') ? 'custom' : 'auto';
      }

      if (empty($settings['attribute_order'])) {
        $settings['attribute_order'] = 'alphabetic';
      }

      if (!empty($settings['attribute_order']) && $settings['attribute_order'] === 'most_used') {
        $settings['attribute_order'] = 'alphabetic';
      }

      // Auto-generated columns always use alphabetic order.
      if (empty($settings['attribute_source']) || $settings['attribute_source'] === 'auto') {
        $settings['attribute_order'] = 'alphabetic';
      }

      if (isset($settings['attribute_criteria'])) {
        unset($settings['attribute_criteria']);
      }
    }
    unset($column);
  }
  unset($device_columns);
}

/**
 * Keep existing availability filters on the classic single checkbox.
 *
 * New elements set options_mode themselves. A missing key is the legacy
 * checkbox. Opening those in the editor would otherwise merge the current
 * seed (all_three) and change the storefront filter.
 *
 * Walks the whole navigation tree. The shared nav-element helper only sees
 * the first block-editor row and column 1, so a filter in another row or in
 * column 2 would stay unset and flip to all three the next time it is edited.
 */
function wcpt_update__availability_filter_options_mode(&$data)
{
  if (empty($data['navigation']) || !is_array($data['navigation'])) {
    return;
  }

  foreach ($data['navigation'] as &$device) {
    if (is_array($device)) {
      wcpt_update__walk_availability_filters($device);
    }
  }
  unset($device);
}

function wcpt_update__walk_availability_filters(&$node)
{
  if (!is_array($node)) {
    return;
  }

  if (isset($node['type']) && $node['type'] === 'availability_filter') {
    wcpt_update__migrate_one_availability_filter($node);
  }

  foreach ($node as &$child) {
    if (is_array($child)) {
      wcpt_update__walk_availability_filters($child);
    }
  }
  unset($child);
}

function wcpt_update__migrate_one_availability_filter(&$element)
{
  if (!empty($element['options_mode'])) {
    return;
  }

  $element['options_mode'] = 'single';

  $hide_label_missing = !isset($element['hide_label']) || $element['hide_label'] === '' || $element['hide_label'] === array();
  if ($hide_label_missing && !empty($element['in_stock_label'])) {
    $element['hide_label'] = wcpt_update__copy_filter_label($element['in_stock_label']);
  }

  // Empty string is meaningful: it hides the clear chip.
  if (!isset($element['clear_filter_label']) && isset($element['clear_filter_label_in_stock'])) {
    $element['clear_filter_label'] = $element['clear_filter_label_in_stock'];
  }

  // Copy onto the current keys so the editor seed cannot replace a custom
  // label with "Available" the first time the filter is opened.
  if (!isset($element['available_label']) && !empty($element['hide_label'])) {
    $element['available_label'] = wcpt_update__copy_filter_label($element['hide_label']);
  }

  if (!isset($element['clear_filter_label_available']) && isset($element['clear_filter_label'])) {
    $element['clear_filter_label_available'] = $element['clear_filter_label'];
  }
}

function wcpt_update__copy_filter_label($label)
{
  if (!is_array($label)) {
    return $label;
  }

  $copy = $label;
  $previous_id = isset($GLOBALS['wcpt_unique_id']) ? $GLOBALS['wcpt_unique_id'] : null;
  wcpt_new_ids($copy);
  if ($previous_id !== null) {
    $GLOBALS['wcpt_unique_id'] = max($previous_id, $GLOBALS['wcpt_unique_id']);
  }

  return $copy;
}

/**
 * Clear older global settings backup data, keeping only the two most recent backups.
 */
function wcpt_clear_older_global_settings_backup_data()
{
  global $wpdb;
  $sql = $wpdb->prepare(
    "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE %s",
    'wcpt_settings_%'
  );
  $existing_options = $wpdb->get_col($sql);

  // Keep the last two options, delete the rest
  $count = count($existing_options);
  if ($count > 2) {
    $to_delete = array_slice($existing_options, 0, $count - 2);
    foreach ($to_delete as $option_name) {
      delete_option($option_name);
    }
  }
}

/**
 * Clear older table backup data, keeping only the two most recent backups.
 *
 * @param int $post_id The post ID for which to clean up meta backups.
 */
function wcpt_clear_older_table_settings_backup_data($post_id)
{
  global $wpdb;

  // Get all backup meta keys for this table, ordered by creation (oldest first)
  $meta_keys = $wpdb->get_col(
    $wpdb->prepare(
      "SELECT meta_key FROM {$wpdb->postmeta} WHERE post_id = %d AND meta_key LIKE %s ORDER BY meta_id ASC",
      $post_id,
      $wpdb->esc_like('wcpt_data_') . '%'
    )
  );

  // If more than two backups exist, remove the oldest, keep the last two most recent
  if (count($meta_keys) > 2) {
    $keys_to_delete = array_slice($meta_keys, 0, count($meta_keys) - 2);
    foreach ($keys_to_delete as $meta_key) {
      delete_post_meta($post_id, $meta_key);
    }
  }
}