<?php
if (!defined('ABSPATH')) {
  exit;
}

$table_data = wcpt_get_table_data();
$table_id = $table_data['id'];

$field_name_orderby = $table_id . '_orderby';

// get table's original default orderby params (from table query settings,
// not from the visitor's current selection / user filters)
$default_params = array(
  'filter' => 'orderby',
  'orderby' => !empty($table_data['query']['orderby']) ? $table_data['query']['orderby'] : 'date',
  'order' => !empty($table_data['query']['order']) ? $table_data['query']['order'] : 'DESC',
  'meta_key' => !empty($table_data['query']['meta_key']) && in_array($table_data['query']['orderby'], array('meta_value_num', 'meta_value')) ? $table_data['query']['meta_key'] : '',
);

// carry over extra criteria for category / attribute / taxonomy defaults
if (!empty($table_data['query']['orderby'])) {
  $keys = array();

  // category
  if ($table_data['query']['orderby'] == 'category') {
    $keys = array_merge(
      $keys,
      array(
        'orderby_focus_category',
        'orderby_ignore_category',
      )
    );
  }

  // attribute
  if (in_array($table_data['query']['orderby'], array('attribute', 'attribute_num'))) {
    $keys = array_merge(
      $keys,
      array(
        'orderby_attribute',
        'orderby_focus_attribute_term',
        'orderby_ignore_attribute_term',
        'orderby_attribute_include_all',
      )
    );
  }

  // taxonomy
  if ($table_data['query']['orderby'] == 'taxonomy') {
    $keys = array_merge(
      $keys,
      array(
        'orderby_taxonomy',
        'orderby_focus_taxonomy_term',
        'orderby_ignore_taxonomy_term',
        'orderby_taxonomy_include_all',
      )
    );
  }

  foreach ($keys as $key) {
    if (!empty($table_data['query'][$key])) {
      $default_params[$key] = $table_data['query'][$key];
    }
  }
}

// ensure drop down options
if (empty($dropdown_options) || !is_array($dropdown_options)) {
  $dropdown_options = json_decode('[{"orderby":"popularity","order":"DESC","meta_key":"","label":"Sort by Popularity"},{"orderby":"rating","order":"DESC","meta_key":"","label":"Sort by Rating"},{"orderby":"price","order":"ASC","meta_key":"","label":"Sort by Price low to high"},{"orderby":"price-desc","order":"DESC","meta_key":"","label":"Sort by Price high to low"},{"orderby":"date","order":"DESC","meta_key":"","label":"Sort by Newness"},{"orderby":"title","order":"ASC","meta_key":"","label":"Sort by Name A - Z"},{"orderby":"title","order":"DESC","meta_key":"","label":"Sort by Name Z - A"}]', true);
}

$dropdown_options = array_values(array_filter($dropdown_options, function ($option) {
  return is_array($option) && !empty($option['orderby']);
}));

// maybe add search relevance option
$relevance_option = wcpt_maybe_apply_sortby_relevance();

foreach ($_GET as $key => $val) {
  if (
    strpos($key, $table_id . '_search') !== false &&
    $val
  ) {
    $relevance_option = true;
    break;
  }
}

// and keep it hidden until search is used
if ($relevance_option) {
  // add the option so it can be auto-selected
  $relevance_params = array(
    'label' => __('Relevance', 'woocoommerce'),
    'orderby' => 'relevance',
    'order' => 'DESC',
  );

  $settings = wcpt_get_settings_data();
  if (!empty($settings['search']['relevance_label'])) {
    $locale = get_locale();
    $translations = array();
    $translation = false;

    foreach (preg_split('/$\R?^/m', trim($settings['search']['relevance_label'])) as $translation_rule) {
      $array = explode(':', $translation_rule);

      // rule with locale code: translation
      if (!empty($array[1])) {
        $translations[trim($array[0])] = stripslashes(trim($array[1]));

        // rule with just default translation
      } else {
        $translations['default'] = stripslashes(trim($array[0]));
      }
    }

    // maybe use defaults
    if (empty($translations[$locale])) {

      if (!empty($translations['default'])) {
        $translation = $translations['default'];
      } else if (!empty($translations['en_US'])) {
        $translation = $translations['en_US'];
      }

    } else {
      $translation = $translations[$locale];

    }

  }

  if (!empty($translation)) {
    $relevance_params['label'] = $translation;
  }

  $dropdown_options[] = $relevance_params;
  $relevance_index = count($dropdown_options) - 1;

  if (
    empty($_GET[$field_name_orderby]) &&
    empty($table_data['query']['sc_attrs']['search_orderby'])
  ) {
    $_GET[$field_name_orderby] = 'relevance';
  }

} else if (
  !empty($_GET[$field_name_orderby]) &&
  $_GET[$field_name_orderby] === 'relevance'
) {
  // option to sort by relevance should not exist
  $_GET[$field_name_orderby] = '';

}

$default_index = wcpt_sortby_get_matching_option_index($default_params, $dropdown_options);

// unique case of sku for default match
if (
  false === $default_index &&
  !empty($default_params['meta_key']) &&
  $default_params['meta_key'] == '_sku'
) {
  $arr = array(
    'orderby' => $default_params['orderby'] === 'meta_value' ? 'sku' : 'sku_num',
    'order' => $default_params['order']
  );
  $default_index = wcpt_sortby_get_matching_option_index($arr, $dropdown_options);
}

// if no dropdown option matches the default, add default as the last option
if ($default_index === false) {
  $default_option = array(
    'label' => !empty($default_option_label) ? $default_option_label : __('Sort by ', 'wc-product-table'),
    'orderby' => $default_params['orderby'],
    'order' => isset($default_params['order']) ? $default_params['order'] : 'ASC',
    'meta_key' => isset($default_params['meta_key']) ? $default_params['meta_key'] : '',
  );
  $dropdown_options[] = $default_option;
  $default_index = count($dropdown_options) - 1;
}

// get current orderby

//-- none selected
if (empty($_GET[$field_name_orderby])) {

  $selected_index = $default_index;

  // matching option found (default was already ensured above)
  $current_params = $dropdown_options[$selected_index];

  //-- user selected
} else {

  $orderby = $_GET[$field_name_orderby];
  // $orderby is a controlled token: 'column_<id>', 'option_<n>', a numeric index,
  // or 'relevance'. The '<id>' segment (e.g. an "attribute_<slug>" column-sort id)
  // reaches label building, the attribute lookup and the stored user filter, so
  // strip anything that isn't a slug character (letters, digits, underscore,
  // hyphen). This stops a crafted value such as "column_attribute_<img ...>" from
  // injecting markup (reflected XSS) while preserving legitimate (incl. non-ASCII)
  // attribute slugs.
  $orderby_clean = preg_replace('/[^\p{L}\p{N}_-]/u', '', (string) $orderby);
  $orderby = is_string($orderby_clean)
    ? $orderby_clean
    : preg_replace('/[^A-Za-z0-9_-]/', '', (string) $orderby);

  //-- -- column sort (column_{index} or column_heading + explicit criteria)
  if (substr($orderby, 0, 7) == 'column_') {

    $data =& $GLOBALS['wcpt_table_data'];
    $sort_id = substr($orderby, 7);
    $device = empty($_GET[$table_id . '_device']) ? 'laptop' : (string) $_GET[$table_id . '_device'];

    // Prefer explicit criteria from the clicked heading (data attrs).
    // Column-index lookup is a fallback for older requests / filter AJAX.
    $column_sorting = null;
    if (function_exists('wcpt_get_column_sorting_info_from_request')) {
      $column_sorting = wcpt_get_column_sorting_info_from_request($table_id);
    }
    if (
      (empty($column_sorting) || empty($column_sorting['orderby'])) &&
      $sort_id !== 'heading' &&
      function_exists('wcpt_get_column_sorting_info')
    ) {
      $column_sorting = wcpt_get_column_sorting_info($sort_id, $device);
    }

    // Filter AJAX appends the active column heading sort id. If that column
    // has no resolvable sorting config, fall back to the table default.
    if (
      empty($column_sorting) ||
      !is_array($column_sorting) ||
      empty($column_sorting['orderby'])
    ) {
      $selected_index = $default_index;
      $current_params = $dropdown_options[$selected_index];
      // Keep user filters aligned with the fallback default.
      $current_params['filter'] = 'orderby';
      wcpt_update_user_filters($current_params, true);

    } else {

      $current_order = isset($_GET[$table_id . '_order']) ? strtolower($_GET[$table_id . '_order']) : 'desc';
      $column_sorting['order'] = in_array($current_order, array('asc', 'desc'), true) ? $current_order : 'desc';
      if ($column_sorting['orderby'] == 'price' && strtolower($current_order) == 'desc') {
        $column_sorting['orderby'] = 'price-desc';
      }

      $selected_index = wcpt_sortby_get_matching_option_index($column_sorting, $dropdown_options);

      // matching option found
      if ($selected_index !== false) {
        $current_params = $dropdown_options[$selected_index];
        // Prefer the column heading's requested order (ASC/DESC flip) over the
        // matched dropdown option's fixed order.
        $current_params['order'] = $column_sorting['order'];
        if (!empty($column_sorting['meta_key'])) {
          $current_params['meta_key'] = $column_sorting['meta_key'];
        }

        // no matching option
      } else {

        // add the column as an option
        $label = __('Sort by ', 'wc-product-table');
        $label_suffix = '';

        if (in_array($column_sorting['orderby'], array('meta_value', 'meta_value_num'))) {
          $label_suffix = !empty($column_sorting['meta_key']) ? $column_sorting['meta_key'] : $column_sorting['orderby'];
        } else {
          $label_suffix = $column_sorting['orderby'];

          if ($label_suffix == 'id') {
            $label_suffix = 'ID';
          }

          if ($label_suffix == 'sku') {
            $label_suffix = 'SKU';
          }

          if ($column_sorting['orderby'] == 'attribute' || $column_sorting['orderby'] == 'attribute_num') {
            $label_suffix = 'Attribute';

            if (!empty($column_sorting['orderby_attribute'])) {
              $attribute = wc_get_attribute(wc_attribute_taxonomy_id_by_name($column_sorting['orderby_attribute']));
              $label_suffix = $attribute ? $attribute->name : $column_sorting['orderby_attribute'];
            }
          }
        }

        $label_suffix = (string) $label_suffix;
        $label_suffix = $label_suffix !== ''
          ? strtoupper($label_suffix[0]) . substr($label_suffix, 1)
          : '';

        $current_params = array(
          'label' => $label . $label_suffix,
          // Suffix is the requested meta key / orderby, not an admin label.
          'label_from_request' => true,
          'orderby' => $column_sorting['orderby'],
          'order' => $column_sorting['order'],
          'meta_key' => isset($column_sorting['meta_key']) ? $column_sorting['meta_key'] : false,
        );

        if (!empty($column_sorting['orderby_attribute'])) {
          $current_params['orderby_attribute'] = $column_sorting['orderby_attribute'];
        }
        if (!empty($column_sorting['orderby_taxonomy'])) {
          $current_params['orderby_taxonomy'] = $column_sorting['orderby_taxonomy'];
        }

        $dropdown_options[] = $current_params;
        $selected_index = count($dropdown_options) - 1;

      }

      $current_params['filter'] = 'orderby';
      wcpt_update_user_filters($current_params, true);

    }

    //-- -- manual
  } else if (is_numeric($orderby)) {

    $selected_index = $orderby - 1;
    $current_params = $dropdown_options[$selected_index];

    $current_params['filter'] = 'orderby';
    wcpt_update_user_filters($current_params, true);

    //-- -- dropdown
  } else if (substr($orderby, 0, 7) == 'option_') {

    $selected_index = (int) substr($orderby, 7);

    if (empty($dropdown_options[$selected_index])) {
      $dropdown_options[$selected_index] = array(
        'label' => __('Sort by ', 'wc-product-table'),
        'orderby' => $default_params['orderby'],
        'order' => $default_params['order'],
        'meta_key' => $default_params['meta_key'],
      );
    }

    $current_params = $dropdown_options[$selected_index];

    $current_params['filter'] = 'orderby';
    wcpt_update_user_filters($current_params, true);

    //-- -- search relevance
  } else if ($orderby === 'relevance') {
    $selected_index = $relevance_index;
    $current_params = $dropdown_options[$relevance_index];

    $current_params['filter'] = 'orderby';
    wcpt_update_user_filters($current_params, true);

    //-- -- raw orderby from readable URLs / shared links (e.g. price-desc, title)
  } else {
    $match = array(
      'orderby' => $orderby,
      'order' => !empty($_GET[$table_id . '_order']) ? $_GET[$table_id . '_order'] : '',
      'meta_key' => !empty($_GET[$table_id . '_meta_key']) ? $_GET[$table_id . '_meta_key'] : '',
    );

    if (!empty($_GET[$table_id . '_column_orderby_attribute'])) {
      $match['orderby_attribute'] = $_GET[$table_id . '_column_orderby_attribute'];
    }
    if (!empty($_GET[$table_id . '_orderby_attribute'])) {
      $match['orderby_attribute'] = $_GET[$table_id . '_orderby_attribute'];
    }
    if (!empty($_GET[$table_id . '_column_orderby_taxonomy'])) {
      $match['orderby_taxonomy'] = $_GET[$table_id . '_column_orderby_taxonomy'];
    }

    // sort=vehicle-make[-desc] from readable URLs → attribute sort
    if (
      empty($match['orderby_attribute']) &&
      !in_array($orderby, array('price', 'price-desc', 'rating', 'popularity', 'rand', 'title', 'menu_order', 'id', 'sku', 'sku_num', 'date', 'modified', 'content', 'category', 'brand', 'attribute', 'attribute_num', 'taxonomy', 'relevance'), true)
    ) {
      $attr_tax = taxonomy_exists('pa_' . $orderby) ? 'pa_' . $orderby : (taxonomy_exists($orderby) ? $orderby : '');
      if ($attr_tax && strpos($attr_tax, 'pa_') === 0) {
        $match['orderby'] = 'attribute';
        $match['orderby_attribute'] = $attr_tax;
      } elseif ($attr_tax) {
        $match['orderby'] = 'taxonomy';
        $match['orderby_taxonomy'] = $attr_tax;
      }
    }

    $selected_index = wcpt_sortby_get_matching_option_index($match, $dropdown_options);

    if ($selected_index !== false) {
      $current_params = $dropdown_options[$selected_index];
      if (!empty($match['order'])) {
        $current_params['order'] = $match['order'];
      }
      $current_params['filter'] = 'orderby';
      wcpt_update_user_filters($current_params, true);
    } else {
      // Keep query orderby working even when no dropdown option matches
      $selected_index = $default_index;
      $current_params = array(
        'filter' => 'orderby',
        'orderby' => $match['orderby'],
        'order' => !empty($match['order']) ? $match['order'] : (!empty($default_params['order']) ? $default_params['order'] : 'ASC'),
        'meta_key' => !empty($match['meta_key']) ? $match['meta_key'] : '',
      );
      if (!empty($match['orderby_attribute'])) {
        $current_params['orderby_attribute'] = $match['orderby_attribute'];
      }
      if (!empty($match['orderby_taxonomy'])) {
        $current_params['orderby_taxonomy'] = $match['orderby_taxonomy'];
      }
      wcpt_update_user_filters($current_params, true);
    }
  }

}

require WCPT_PLUGIN_PATH . 'templates/partials/nav_filter_display_classes.php';

// heading row
if (empty($heading)) {
  $heading = '';
}

if (!$heading = wcpt_parse_2($heading)) {
  $container_html_class .= ' wcpt-no-heading';
  // Combobox still has a trigger (placeholder / selected); don't force open.
  if ($display_type !== 'combobox') {
    $container_html_class .= ' wcpt-filter-open';
  }
}

// filter open in sidebar
$accordion_always_open = true;
if (
  !empty($position) &&
  $position === 'left_sidebar' &&
  !empty($accordion_always_open)
) {
  $container_html_class .= wcpt_nav_filter_sidebar_open_classes($display_type);
}

$sort_is_non_default = ((int) $selected_index !== (int) $default_index);
if ($sort_is_non_default) {
  $container_html_class .= ' wcpt-filter--active';
}

?>
<!-- wcpt-nav-part:sort_by -->
<div class="<?php echo esc_attr($container_html_class); ?>" data-wcpt-filter="sort_by" <?php
   if (
     !empty($position) &&
     $position == 'header' &&
     wcpt_nav_filter_display_is_menu($display_type)
   ) {
     ?> data-wcpt-heading_format__op_selected="only_selected" <?php } ?>>
  <?php
  ob_start();
  ?>

  <!-- options menu -->
  <div class="<?php echo esc_attr($options_container_html_class); ?>">
    <?php
    $selected_label = '';
    $selected_label_from_request = false;
    foreach ($dropdown_options as $option_index => $option) {
      if (!is_array($option) || empty($option['orderby'])) {
        continue;
      }

      if ($selected_index == $option_index) {
        $checked = ' checked="checked" ';
        $selected_label = $option['label'];
        $selected_label_from_request = !empty($option['label_from_request']);
        $active = ' wcpt-active ';
      } else {
        $checked = '';
        $active = '';
      }

      $value = $option['orderby'] == 'relevance' ? 'relevance' : 'option_' . $option_index;

      ?>
      <div class="<?php echo esc_attr($single_option_container_html_class); ?>">
        <label class="<?php echo esc_attr($active . (($default_index === $option_index) ? ' wcpt-default-option' : '')); ?>">
          <input type="radio" name="<?php echo esc_attr($field_name_orderby); ?>" <?php echo $checked; ?>
            value="<?php echo esc_attr($value); ?>" class="wcpt-filter-radio"
            data-wcpt-orderby="<?php echo esc_attr(isset($option['orderby']) ? $option['orderby'] : ''); ?>"
            data-wcpt-order="<?php echo esc_attr(isset($option['order']) ? $option['order'] : ''); ?>"
            data-wcpt-meta-key="<?php echo esc_attr(isset($option['meta_key']) ? $option['meta_key'] : ''); ?>"
            data-wcpt-orderby-attribute="<?php echo esc_attr(isset($option['orderby_attribute']) ? $option['orderby_attribute'] : ''); ?>"
            data-wcpt-orderby-taxonomy="<?php echo esc_attr(isset($option['orderby_taxonomy']) ? $option['orderby_taxonomy'] : ''); ?>"><span>
            <?php echo wcpt_esc_nav_label($option['label'], !empty($option['label_from_request'])); ?>
          </span>
        </label>
      </div>
      <?php
    }

    ?>
  </div>

  <?php
  $dropdown_menu = ob_get_clean();
  ?>

  <?php
  if (
    !empty($enable_icon) &&
    $display_type === 'combobox' &&
    $heading
  ) {
    ob_start();
    wcpt_icon('arrows-up-down');
    $heading = '<div class="wcpt-item-row">' . ob_get_clean() . $heading . '</div>';
  }
  require WCPT_PLUGIN_PATH . 'templates/partials/nav_filter_combobox_label.php';
  ?>
  <div class="wcpt-filter-heading">
    <!-- icon (not used for combobox — trigger already has chevron) -->
    <?php if (!empty($enable_icon) && $display_type !== 'combobox' && !empty($position) && $position == 'header'): ?>
      <?php wcpt_icon('arrows-up-down'); ?>
    <?php endif; ?>
    <!-- label -->
    <span class="<?php echo esc_attr($heading_html_class); ?>">
      <!-- icon -->
      <?php if (!empty($enable_icon) && $display_type !== 'combobox' && (empty($position) || $position !== 'header')): ?>
        <?php wcpt_icon('arrows-up-down'); ?>
      <?php endif; ?>
      <?php
      if ($display_type === 'combobox') {
        // Placeholder + optional SSR selection as direct children of .wcpt-dropdown-label.
        require WCPT_PLUGIN_PATH . 'templates/partials/nav_filter_trigger_label.php';
        if ($selected_label) {
          echo '<span class="wcpt-combobox-selection">' . wcpt_esc_nav_label($selected_label, $selected_label_from_request) . '</span>';
        }
      } elseif (wcpt_nav_filter_display_is_menu($display_type) && !empty($position) && $position == 'header') {
        echo '<span>' . wcpt_esc_nav_label($selected_label, $selected_label_from_request) . '</span>';
      } else {
        echo '<span>' . $heading . '</span>';
      }
      ?>
    </span>
    <?php wcpt_icon('chevron-down'); ?>
  </div>

  <?php echo $dropdown_menu; ?>

</div>
<!-- /wcpt-nav-part:sort_by -->