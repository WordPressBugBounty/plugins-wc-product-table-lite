<?php

function wcpt_print_styles()
{
  $wcpt_parse_style = wcpt_parse_style();
  ob_start();
  echo '<style>';
  echo wcpt_parse_media_query_toggle();
  // echo wcpt_parse_style();
  echo $wcpt_parse_style;
  echo wcpt_parse_elements_style();
  echo wcpt_parse_columns_style();
  echo wcpt_parse_custom_css();
  do_action('wcpt_print_styles');
  echo '</style>';
  echo str_replace(array('\r', '\n', '\t', '  ', '   '), ' ', ob_get_clean());
  // echo ob_get_clean();
}

// max-width breakpoints (always register on $GLOBALS so enqueue / CLI
// bootstrap never sees an undefined key under PHP 8.4+)
$GLOBALS['wcpt_breakpoints'] = array(
  'tablet' => '1199',
  'phone' => '749',
);
$wcpt_breakpoints = &$GLOBALS['wcpt_breakpoints'];

function wcpt_parse_style()
{
  $table_data = wcpt_get_table_data();

  $style = apply_filters('wcpt_parse_style_data', $table_data['style']);
  $css_string = apply_filters('wcpt_parse_style_css_string', '');

  $divisions = array(
    'laptop',
    'tablet',
    'phone',
    'navigation',
  );

  foreach ($divisions as $division) {

    if (empty($style[$division])) {
      continue; // device has no selectors
    }

    $division_style_string = '';

    // special styling needs
    extract(
      apply_filters(
        'wcpt_style_division',
        array(
          'style_division' => $style[$division],
          'division_style_string' => $division_style_string,
        )
      )
    );

    // add in :hover & :selected
    foreach ($style_division as $selector => &$props) {

      if (empty($props) || !is_array($props)) {
        continue;
      }

      // append selectors for :hover :selected props
      foreach ($props as $prop => $val) {

        // skip properties that start with underscore (e.g. _sticky_enabled)
        if (strlen($prop) > 0 && $prop[0] === '_') {
          continue;
        }

        // collect hover
        if (
          strlen($prop) > 6 &&
          ':hover' == substr($prop, -6)
        ) {
          if (empty($style_division[$selector . ':hover'])) {
            $style_division[$selector . ':hover'] = array();
          }
          $style_division[$selector . ':hover'][substr($prop, 0, -6)] = $val;

          // collect selected
        } else if (
          strlen($prop) > 9 &&
          ':selected' == substr($prop, -9)
        ) {
          if (empty($style_division[$selector . '.wcpt-active'])) {
            $style_division[$selector . '.wcpt-active'] = array();
          }
          $style_division[$selector . '.wcpt-active'][substr($prop, 0, -9)] = $val;

        } else {
          continue;
        }

        // remove :hover :selected pseudo props
        unset($props[$prop]);
      }

    }
    unset($props);

    // for the device iterate over all its selectors
    foreach ($style_division as $selector => $props) {

      if (empty($props) || !is_array($props)) {
        // selector has no props or not a selector but special prop like inheritance
        continue;
      }

      // build selector props string
      $props_string = '';
      foreach ($props as $prop => $val) {
        extract(
          apply_filters(
            'wcpt_style_prop_val',
            array(
              'prop' => $prop,
              'val' => $val,
              'selector' => $selector,
            )
          )
        );

        if ($val && gettype($val) == 'string') {
          $props_string .= $prop . ':' . $val . ';';
        }
      }

      // deliver selector props string
      if ($props_string) {
        $division_style_string .= ' ' . $selector . '{' . $props_string . '}';
      }

    }

    $division_style_string = str_replace('[device]', '', $division_style_string);

    // media query
    // wrapping the style string inside a media query 

    //-- laptop
    if ($division == 'laptop') {

      $min_width = '0';

      // apply above phone breakpoint
      if (empty($style['phone']['inherit_tablet_style'])) {
        $min_width = (int) $GLOBALS['wcpt_breakpoints']['phone'] + 1;
      }

      // apply above tablet breakpoint
      if (empty($style['tablet']['inherit_laptop_style'])) {
        $min_width = (int) $GLOBALS['wcpt_breakpoints']['tablet'] + 1;
      }

      $division_style_string = '@media(min-width:' . $min_width . 'px){' . $division_style_string . '}';

      //-- tablet
    } else if ($division == 'tablet') {

      $max_width = $GLOBALS['wcpt_breakpoints']['tablet'];
      $min_width = '0';

      // apply above phone breakpoint
      if (empty($style['phone']['inherit_tablet_style'])) {
        $min_width = (int) $GLOBALS['wcpt_breakpoints']['phone'] + 1;
      }

      $division_style_string = '@media(max-width: ' . $max_width . 'px) and (min-width:' . $min_width . 'px){' . $division_style_string . '}';

      //-- phone
    } else if ($division == 'phone') {

      $max_width = $GLOBALS['wcpt_breakpoints']['phone'];

      // apply upto phone breakpoint
      $division_style_string = '@media(max-width:' . $max_width . 'px){' . $division_style_string . '}';

    }

    // deliver device style string
    $css_string .= $division_style_string;

  }

  $css_string = str_replace(
    array(
      '[container]',
      '[id]'
    ),
    array(
      '#wcpt-' . $table_data['id'],
      $table_data['id']
    ),
    $css_string
  );

  return $css_string;
}

// based on current device width, using media query, show the appropriate table
function wcpt_parse_media_query_toggle()
{

  $table_data = wcpt_get_table_data();
  // Single-device container system: server prints one wrapper, JS swaps via AJAX.
  // The legacy CSS toggle hides "other" device wrappers; with one wrapper it can
  // hide the only table on tablet/phone widths. Keep a filter escape hatch.
  if (apply_filters('wcpt_single_device_container', true, $table_data)) {
    return '';
  }
  $table_id = $table_data['id'];

  ob_start();

  // device columns
  $laptop_columns = wcpt_get_device_columns('laptop', $table_data);
  $tablet_columns = wcpt_get_device_columns('tablet', $table_data);
  $phone_columns = wcpt_get_device_columns('phone', $table_data);

  $breakpoints = $GLOBALS['wcpt_breakpoints'];

  // tablet
  if ($tablet_columns) {
    ?>
    @media (max-width:<?php echo esc_attr($breakpoints['tablet']); ?>px)
    <?php echo ' and '; // prettier keeps removing the spacing around 'and' ?>
    (min-width:<?php echo esc_attr($breakpoints['phone']); ?>px) {
    #wcpt-<?php echo esc_attr($table_id); ?> .wcpt-device-tablet {
    display: block;
    }

    #wcpt-<?php echo esc_attr($table_id); ?> .wcpt-device-laptop,
    #wcpt-<?php echo esc_attr($table_id); ?> .wcpt-device-phone {
    display: none;
    }
    }
    <?php
  }

  // phone
  if ($phone_columns) {
    ?>
    @media (max-width:<?php echo esc_attr($breakpoints['phone']); ?>px) {
    #wcpt-<?php echo esc_attr($table_id); ?> .wcpt-device-phone {
    display: block;
    }

    #wcpt-<?php echo esc_attr($table_id); ?> .wcpt-device-tablet,
    #wcpt-<?php echo esc_attr($table_id); ?> .wcpt-device-laptop {
    display: none;
    }
    }
    <?php
  }

  return ob_get_clean();
}

// css shortcodes facility
function wcpt_parse_custom_css()
{
  $data = wcpt_get_table_data();

  if (empty($data['style']['css'])) {
    return;
  }

  $wcpt_selector = '#wcpt-' . $data['id'];
  $arr = array(
    '[container]' => $wcpt_selector,
    '[id]' => $data['id'],
    '[table]' => $wcpt_selector . ' .wcpt-table',
    '[heading_row]' => $wcpt_selector . ' .wcpt-heading-row',

    '[heading_cell]' => $wcpt_selector . ' .wcpt-heading-row .wcpt-heading',
    '[heading_cell_even]' => $wcpt_selector . ' .wcpt-heading-row .wcpt-heading:nth-child(even)',
    '[heading_cell_odd]' => $wcpt_selector . ' .wcpt-heading-row .wcpt-heading:nth-child(odd)',

    '[row]' => $wcpt_selector . ' .wcpt-row',
    '[row_even]' => $wcpt_selector . ' .wcpt-row:nth-child(even)',
    '[row_odd]' => $wcpt_selector . ' .wcpt-row:nth-child(odd)',

    '[cell]' => $wcpt_selector . ' .wcpt-cell',
    '[cell_even]' => $wcpt_selector . ' .wcpt-cell:nth-child(even)',
    '[cell_odd]' => $wcpt_selector . ' .wcpt-cell:nth-child(odd)',

    '[tablet]' => ' @media(max-width: 1199px){',
    '[/tablet]' => '} ',

    '[phone]' => ' @media(max-width: 749px){',
    '[/phone]' => '} ',
  );

  $search = array_keys($arr);
  $replace = array_values($arr);

  return str_replace($search, $replace, $data['style']['css']);
}

// pull out css from the elements
function wcpt_parse_elements_style()
{
  $data = wcpt_get_table_data();
  $wcpt_selector = '#wcpt-' . $data['id'];
  $elements = wcpt_get_column_elements($data);
  $css = '';

  foreach ($elements as $element_type => $element_rows) {
    foreach ($element_rows as $element_settings) {
      if (!empty($element_settings['style'])) {
        $element_settings_style = '';

        $css_string = '';
        $style = &$element_settings['style'];
        foreach ($style as $selector => $props) {
          if (empty($props)) {
            continue;
          }

          $string = '';
          // collect style props for selector
          foreach ($props as $prop => $val) {
            extract(
              apply_filters(
                'wcpt_style_prop_val',
                array(
                  'prop' => $prop,
                  'val' => $val,
                  'selector' => $selector,
                )
              )
            );

            if ($val != '') {
              $string .= $prop . ':' . $val . ';';
            }

          }

          if ($string) {
            $css_string .= ' ' . $selector . '{' . $string . '}';
          }
        }

        if ($css_string && $element_settings['settings']) {
          $container_selector = $wcpt_selector . ' .wcpt-' . $element_type . '-' . sanitize_title($element_settings['settings']);
          $css_string = str_replace('[container]', $container_selector, $css_string);

          $css .= $css_string;
        }

      }
    }
  }

  return $css;
}

// pull out css from the columns
function wcpt_parse_columns_style()
{
  $data = wcpt_get_table_data();
  $wcpt_selector = '#wcpt-' . $data['id'];
  global $wcpt_breakpoints;
  $devices = array(
    'laptop' => '',
    'tablet' => $wcpt_breakpoints['tablet'],
    'phone' => $wcpt_breakpoints['phone'],
  );

  ob_start();

  foreach ($devices as $device => $max_width) {

    $device_columns = wcpt_get_device_columns($device, $data);

    if (!$device_columns) {
      continue;
    }

    if ($max_width) {
      echo ' @media(max-width:' . esc_attr($max_width) . '){';
    }

    foreach ($device_columns as $column_key => $column) {
      if (empty($column['style'])) {
        continue;
      }

      echo ' ' . esc_attr($wcpt_selector) . ' .wcpt-cell:nth-child(' . esc_attr($column_key + 1) . ') {';

      $selector = $wcpt_selector . ' .wcpt-cell:nth-child(' . ($column_key + 1) . ')';
      foreach ($column['style'] as $prop => $val) {
        extract(
          apply_filters(
            'wcpt_style_prop_val',
            array(
              'prop' => $prop,
              'val' => $val,
              'selector' => $selector,
            )
          )
        );

        echo esc_attr($prop) . ':' . esc_attr($val) . ';';
      }

      echo '}';

    }

    if ($max_width) {
      echo '}';
    }

  }

  return ob_get_clean();

}

// append "px" to style vals
add_filter('wcpt_style_prop_val', 'wcpt_style_prop_val_filter');
function wcpt_style_prop_val_filter($arr)
{
  if (
    is_numeric($arr['val']) &&
    !in_array($arr['prop'], array('opacity', 'font-weight', 'border-spacing', 'aspect-ratio', 'object-fit'))
  ) {
    $arr['val'] .= 'px';
  }

  return $arr;
}

// Checkbox size and color are stored as custom props and printed on the input.
add_filter('wcpt_parse_style_2_data', 'wcpt_style__checkbox_size_color');
function wcpt_style__checkbox_size_color($item)
{
  if (
    empty($item['type']) ||
    $item['type'] !== 'checkbox' ||
    empty($item['style']['[id]']) ||
    !is_array($item['style']['[id]'])
  ) {
    return $item;
  }

  $props = $item['style']['[id]'];
  $target = '[id] .wcpt-cart-checkbox';

  if (!isset($item['style'][$target]) || !is_array($item['style'][$target])) {
    $item['style'][$target] = array();
  }

  if (!empty($props['--wcpt-cart-checkbox-size'])) {
    $item['style'][$target]['width'] = $props['--wcpt-cart-checkbox-size'];
    $item['style'][$target]['height'] = $props['--wcpt-cart-checkbox-size'];
    unset($item['style']['[id]']['--wcpt-cart-checkbox-size']);
  }

  if (!empty($props['--wcpt-cart-checkbox-color'])) {
    $item['style'][$target]['accent-color'] = $props['--wcpt-cart-checkbox-color'];
    unset($item['style']['[id]']['--wcpt-cart-checkbox-color']);
  }

  if (empty($item['style'][$target])) {
    unset($item['style'][$target]);
  }

  if (empty($item['style']['[id]'])) {
    unset($item['style']['[id]']);
  }

  return $item;
}

// parse element and row style
function wcpt_parse_style_2($item, $important = false)
{
  $item = apply_filters('wcpt_parse_style_2_data', $item);

  if (empty($item['style'])) {
    return;
  }

  // product image width fix
  if (
    !empty($item['type']) &&
    $item['type'] == 'product_image' &&
    !empty($item['style']) &&
    !empty($item['style']['[id]']) &&
    !empty($item['style']['[id]']['max-width'])
  ) {
    $item['style']['[id]']['width'] = $item['style']['[id]']['max-width'];
    unset($item['style']['[id]']['max-width']);
  }

  // Line separator used to store plain CSS props (height, background-color,
  // margin-*) while the front end draws via --wcpt-line-separator-* vars.
  // Remap legacy keys so saved element styles keep working.
  if (
    !empty($item['type']) &&
    $item['type'] === 'line_separator' &&
    !empty($item['style']['[id]']) &&
    is_array($item['style']['[id]'])
  ) {
    $line_props = &$item['style']['[id]'];
    $legacy_map = array(
      'height' => '--wcpt-line-separator-height',
      'background-color' => '--wcpt-line-separator-background-color',
      'margin-top' => '--wcpt-line-separator-gap-above',
      'margin-bottom' => '--wcpt-line-separator-gap-below',
      'border-radius' => '--wcpt-line-separator-border-radius',
    );

    foreach ($legacy_map as $legacy => $css_var) {
      if (
        !empty($line_props[$legacy]) &&
        empty($line_props[$css_var])
      ) {
        $line_props[$css_var] = $line_props[$legacy];
      }
      unset($line_props[$legacy]);
    }
    unset($line_props);
  }

  if (!isset($item['id'])) {
    return;
  }

  $id = '.wcpt-' . $item['id'];
  foreach ($item['style'] as $selector => $props) {
    if (!isset($GLOBALS['wcpt_table_data']['style_items'][$selector])) { // elm not already parsed
      $props_string = '';
      $hover_style = array();
      $selected_style = array();

      // border-solid property fix
      if (
        (
          !empty($props['border-color']) ||
          !empty($props['border-width'])
        )
        &&
        empty($props['border-style'])
      ) {
        $props['border-style'] = 'solid';

      } else if (
        !empty($props['border-style']) &&
        empty($props['border-width']) &&
        empty($props['border-color'])
      ) {
        $props['border-style'] = '';
      }

      if (is_array($props)) {
        foreach ($props as $prop => $val) {
          // collect hover state props
          if (
            strlen($prop) > 6 &&
            ':hover' == substr($prop, -6)
          ) {
            $hover_style[substr($prop, 0, -6)] = $val;

            // collect selected state props
          } else if (
            strlen($prop) > 9 &&
            ':selected' == substr($prop, -9)
          ) {
            $selected_style[substr($prop, 0, -9)] = $val;

            // process normal state props
          } else {
            extract(
              apply_filters(
                'wcpt_style_prop_val',
                array(
                  'prop' => $prop,
                  'val' => $val,
                  'selector' => $selector,
                )
              )
            );

            if ($val && gettype($val) == 'string') {
              $props_string .= $prop . ':' . $val . ($important ? ' !important' : '') . ';';
            }

          }

        }
      }

      $table_data = wcpt_get_table_data();

      $selector = str_replace(
        array(
          '[id]',
          '[wcpt_id]'
        ),
        array(
          $id,
          '#wcpt-' . $table_data['id']
        ),
        $selector
      );
      $GLOBALS['wcpt_table_data']['style_items'][$selector] = ' ' . $selector . '{' . $props_string . '} ';

      // parse hover
      if (count($hover_style)) {
        wcpt_parse_style_2(
          array( // dummy elm with bare info
            'id' => $item['id'],
            'style' => array(
              $selector . ':hover' => $hover_style
            )
          ),
          $important
        );
      }

      // parse selected
      if (count($selected_style)) {
        wcpt_parse_style_2(
          array( // dummy elm with bare info
            'id' => $item['id'],
            'style' => array(
              $selector . '.wcpt-active' => $selected_style
            )
          ),
          $important
        );
      }

    }
  }
}

function wcpt_item_styles()
{
  $data = wcpt_get_table_data();
  if (empty($data['style_items'])) {
    return;
  }

  $style_markup = '<style>';
  foreach ($data['style_items'] as $itm_selector => $itm_style_props) {
    if (strpos($itm_style_props, '{}') === false) {
      if (strpos($itm_style_props, '#wcpt-' . $data['id']) === false) {
        $style_markup .= ' #wcpt-' . esc_attr($data['id']) . ' ' . esc_html($itm_style_props);
      } else {
        $style_markup .= ' ' . esc_html($itm_style_props);
      }
      $style_markup .= ' body ' . $itm_style_props;
    }
  }
  $style_markup .= '</style>';
  echo $style_markup;
}

/**
 * Collect element styles for a product row without printing row markup.
 */
function wcpt_register_product_row_styles($columns, $product)
{
  if (empty($columns) || !is_array($columns)) {
    return;
  }

  foreach ($columns as $column) {
    if (empty($column['cell'])) {
      continue;
    }

    wcpt_parse_style_2(apply_filters('wcpt_parse_style_column_cell_data', $column['cell']));

    if (empty($column['cell']['template'])) {
      continue;
    }

    ob_start();
    wcpt_parse_2($column['cell']['template'], $product);
    ob_end_clean();
  }
}

// transfer search element styling to inner elements
add_filter('wcpt_element', 'wcpt_style__search_bar_modify');
function wcpt_style__search_bar_modify($elm)
{
  if (
    !empty($elm['type']) &&
    $elm['type'] == 'search' &&
    !empty($elm['style']) &&
    !empty($elm['style']['[id]'])
  ) {
    // height and width transfered to .wcpt-search
    if (!empty($elm['style']['[id]']['width'])) {
      $elm['style']['[id] > .wcpt-search']['width'] = $elm['style']['[id]']['width'];
      unset($elm['style']['[id]']['width']);
    }

    if (!empty($elm['style']['[id]']['height'])) {
      $elm['style']['[id] > .wcpt-search']['height'] = $elm['style']['[id]']['height'];
      unset($elm['style']['[id]']['height']);
    }

    // font size and color transferred to input
    if (!empty($elm['style']['[id]']['font-size'])) {
      $elm['style']['[id] input.wcpt-search-input']['font-size'] = $elm['style']['[id]']['font-size'];
      unset($elm['style']['[id]']['font-size']);
    }

    if (!empty($elm['style']['[id]']['color'])) {
      $elm['style']['[id] input.wcpt-search-input']['color'] = $elm['style']['[id]']['color'];
      unset($elm['style']['[id]']['color']);
    }

    // border width transferred to .wcpt-search
    if (!empty($elm['style']['[id]']['border-width'])) {
      $elm['style']['[id] input.wcpt-search-input']['border-width'] = $elm['style']['[id]']['border-width'];
      unset($elm['style']['[id]']['border-width']);
    }

    // border-color transferred to .wcpt-search:hover
    if (!empty($elm['style']['[id]']['border-color'])) {
      $elm['style']['[id] input.wcpt-search-input']['border-color'] = $elm['style']['[id]']['border-color'];
      unset($elm['style']['[id]']['border-color']);
    }

    // border-color:hover transferred to .wcpt-search:hover
    if (!empty($elm['style']['[id]']['border-color:hover'])) {
      $elm['style']['[id] input.wcpt-search-input:hover']['border-color'] = $elm['style']['[id]']['border-color:hover'];
      unset($elm['style']['[id]']['border-color:hover']);
    }

    // border-radius transferred to .wcpt-search
    if (!empty($elm['style']['[id]']['border-radius'])) {
      $elm['style']['[id] input.wcpt-search-input']['border-radius'] = $elm['style']['[id]']['border-radius'];
      unset($elm['style']['[id]']['border-radius']);
    }
  }

  return $elm;
}

// container set text related css vars
add_filter('wcpt_parse_style_data', 'wcpt_style__container_inherit_secondary_text_color');
function wcpt_style__container_inherit_secondary_text_color($style)
{
  $devices = ['laptop', 'tablet', 'phone'];
  foreach ($devices as $device) {
    if (!empty($style[$device]['[container]'])) {
      // font size
      if (!empty($style[$device]['[container]']['font-size'])) {
        $style[$device]['[container]']['--wcpt-font-size'] = $style[$device]['[container]']['font-size'];
      }
      // primary text color
      if (!empty($style[$device]['[container]']['color'])) {
        $style[$device]['[container]']['--wcpt-primary-text-color'] = $style[$device]['[container]']['color'];
      }
      // inherit secondary text color from container color
      if (
        !empty($style[$device]['[container]']['color']) &&
        empty($style[$device]['[container]']['--wcpt-secondary-text-color'])
      ) {
        $style[$device]['[container]']['--wcpt-secondary-text-color'] = $style[$device]['[container]']['color'];
      }
    }
  }
  return $style;
}

// table style selectors that only apply when the variable is explicitly set
add_filter('wcpt_parse_style_data', 'wcpt_style__explicitly_set_selector');
function wcpt_style__explicitly_set_selector($style)
{
  $devices = ['laptop', 'tablet', 'phone'];

  $term_text_color_map = array(
    '--wcpt-attribute-term-text-color' => array(
      '[container] .wcpt-attribute',
      '[container] .wcpt-attribute + .wcpt-term-separator',
      '[container] .wcpt-attribute:hover',
      '[container] .wcpt-attributes > .wcpt-property-label',
    ),
    '--wcpt-attribute-term-text-color-hover' => array(
      '[container] .wcpt-attribute:hover',
    ),
    '--wcpt-attribute-term-text-color-selected' => array(
      '[container] .wcpt-attribute[data-wcpt-filtering="true"]',
    ),
    '--wcpt-category-term-text-color' => array(
      '[container] .wcpt-category',
      '[container] .wcpt-category + .wcpt-term-separator',
      '[container] .wcpt-category:hover',
      '[container] .wcpt-categories > .wcpt-property-label',
    ),
    '--wcpt-category-term-text-color-hover' => array(
      '[container] .wcpt-category:hover',
    ),
    '--wcpt-category-term-text-color-selected' => array(
      '[container] .wcpt-category[data-wcpt-filtering="true"]',
    ),
    '--wcpt-tag-term-text-color' => array(
      '[container] .wcpt-tag',
      '[container] .wcpt-tag + .wcpt-term-separator',
      '[container] .wcpt-tag:hover',
      '[container] .wcpt-tags > .wcpt-property-label',
    ),
    '--wcpt-tag-term-text-color-hover' => array(
      '[container] .wcpt-tag:hover',
    ),
    '--wcpt-tag-term-text-color-selected' => array(
      '[container] .wcpt-tag[data-wcpt-filtering="true"]',
    ),
  );

  foreach ($devices as $device) {
    // Handle wcpt-title-color
    if (
      !empty($style[$device]['[container]']) &&
      !empty($style[$device]['[container]']['--wcpt-title-color'])
    ) {
      if (empty($style[$device]['[container] .wcpt-title'])) {
        $style[$device]['[container] .wcpt-title'] = [];
      }
      $style[$device]['[container] .wcpt-title']['color'] = 'var(--wcpt-title-color)';
    }
    // Handle wcpt-sku-color
    if (
      !empty($style[$device]['[container]']) &&
      !empty($style[$device]['[container]']['--wcpt-sku-color'])
    ) {
      if (empty($style[$device]['[container] .wcpt-sku'])) {
        $style[$device]['[container] .wcpt-sku'] = [];
      }
      $style[$device]['[container] .wcpt-sku']['color'] = 'var(--wcpt-sku-color)';
      if (empty($style[$device]['[container] .wcpt-sku:hover'])) {
        $style[$device]['[container] .wcpt-sku:hover'] = [];
      }
      $style[$device]['[container] .wcpt-sku:hover']['color'] = 'var(--wcpt-sku-color)';
    }
    // Handle wcpt-sku-color-hover
    if (
      !empty($style[$device]['[container]']) &&
      !empty($style[$device]['[container]']['--wcpt-sku-color-hover'])
    ) {
      if (empty($style[$device]['[container] .wcpt-sku:hover'])) {
        $style[$device]['[container] .wcpt-sku:hover'] = [];
      }
      $style[$device]['[container] .wcpt-sku:hover']['color'] = 'var(--wcpt-sku-color-hover)';
    }
    // Handle wcpt-product-image-aspect-ratio
    if (
      !empty($style[$device]['[container]']) &&
      !empty($style[$device]['[container]']['--wcpt-product-image-aspect-ratio'])
    ) {
      if (empty($style[$device]['[container] .wcpt-product-image-wrapper img.wp-post-image'])) {
        $style[$device]['[container] .wcpt-product-image-wrapper img.wp-post-image'] = [];
      }
      $style[$device]['[container] .wcpt-product-image-wrapper img.wp-post-image']['aspect-ratio'] = 'var(--wcpt-product-image-aspect-ratio)';
    }

    // Handle term text colors (undefined selectors — only apply when explicitly set)
    foreach ($term_text_color_map as $css_var => $selectors) {
      if (
        empty($style[$device]['[container]']) ||
        empty($style[$device]['[container]'][$css_var])
      ) {
        continue;
      }

      foreach ($selectors as $selector) {
        if (empty($style[$device][$selector])) {
          $style[$device][$selector] = [];
        }
        $style[$device][$selector]['color'] = 'var(' . $css_var . ')';
      }
    }
  }

  return $style;
}

// Set responsive navigation horizontal alignment
add_filter('wcpt_data', 'wcpt_style__responsive_navigation_header_alignment', 10, 2);
function wcpt_style__responsive_navigation_header_alignment($table_data, $context)
{
  if (
    !empty($table_data['style']['navigation']) &&
    !empty($table_data['style']['navigation']['[container] .wcpt-header.wcpt-navigation']) &&
    !empty($table_data['style']['navigation']['[container] .wcpt-header.wcpt-navigation']['--wcpt-nav-header-responsive-alignment'])
  ) {
    $table_data['style']['navigation']['[container] .wcpt-responsive-navigation'] = array();
    $table_data['style']['navigation']['[container] .wcpt-responsive-navigation']['--wcpt-nav-header-responsive-alignment'] = $table_data['style']['navigation']['[container] .wcpt-header.wcpt-navigation']['--wcpt-nav-header-responsive-alignment'];
    $table_data['style']['navigation']['[container] .wcpt-grid-table-view-switcher'] = array();
    $table_data['style']['navigation']['[container] .wcpt-grid-table-view-switcher']['--wcpt-nav-header-responsive-alignment'] = $table_data['style']['navigation']['[container] .wcpt-header.wcpt-navigation']['--wcpt-nav-header-responsive-alignment'];
  }
  return $table_data;
}

// Modify quantity element style
add_filter('wcpt_element', 'wcpt_style__quantity_element_modify');
function wcpt_style__quantity_element_modify($elm)
{
  if (
    !empty($elm['type']) &&
    $elm['type'] == 'quantity' &&
    !empty($elm['style']) &&
    !empty($elm['style']['[id].wcpt-display-type-input']) &&
    !empty($elm['style']['[id].wcpt-display-type-input']['border-radius'])
  ) {
    $border_radius = !empty($elm['style']['[id].wcpt-display-type-input']['border-radius']) ? $elm['style']['[id].wcpt-display-type-input']['border-radius'] : '3px';
    $border_width = !empty($elm['style']['[id].wcpt-display-type-input']['border-width']) ? $elm['style']['[id].wcpt-display-type-input']['border-width'] : '1px';

    // Extract numeric values
    $radius_val = is_numeric($border_radius) ? $border_radius : intval($border_radius);
    $width_val = is_numeric($border_width) ? $border_width : intval($border_width);

    // Check if border radius is numeric or has px suffix
    if (is_numeric($border_radius) || (substr($border_radius, -2) === 'px')) {
      // Set controller border radius accounting for border width
      if (empty($elm['style']['[id].wcpt-display-type-input .wcpt-qty-controller'])) {
        $elm['style']['[id].wcpt-display-type-input .wcpt-qty-controller'] = array();
      }
      $elm['style']['[id].wcpt-display-type-input .wcpt-qty-controller']['border-radius'] = ($radius_val - $width_val) . 'px';
    }
  }
  return $elm;
}

// Modify select variation element style
add_filter('wcpt_element', 'wcpt_style__select_variation_element_modify');
function wcpt_style__select_variation_element_modify($elm)
{
  if (
    empty($elm['type']) ||
    $elm['type'] != 'select_variation' ||
    empty($elm['style']['[id] .variations']['flex-direction'])
  ) {
    return $elm;
  }

  $val = trim($elm['style']['[id] .variations']['flex-direction']);
  $variations_style = &$elm['style']['[id] .variations'];

  if ($val === 'column') {
    $variations_style['align-items'] = 'stretch';
    $variations_style['width'] = '100%';

    $wrapper_key = '[id] .wcpt-variation-attribute-dropdown-wrapper';
    if (empty($elm['style'][$wrapper_key])) {
      $elm['style'][$wrapper_key] = array();
    }
    $elm['style'][$wrapper_key]['width'] = '100%';
    $elm['style'][$wrapper_key]['display'] = 'block';

    $select_key = '[id] .wcpt-variation-attribute-dropdown-wrapper select';
    if (empty($elm['style'][$select_key])) {
      $elm['style'][$select_key] = array();
    }
    if (empty($elm['style'][$select_key]['width'])) {
      $elm['style'][$select_key]['width'] = '100%';
    }
  } else if ($val === 'row') {
    $variations_style['flex-wrap'] = 'nowrap';
  }

  return $elm;
}

// Modify tooltip style
add_filter('wcpt_element', 'wcpt_style__tooltip_style_modify');
function wcpt_style__tooltip_style_modify($elm)
{
  if (
    !empty($elm['type']) &&
    ($elm['type'] == 'tooltip' || $elm['type'] == 'tooltip__nav') &&
    !empty($elm['style']) &&
    !empty($elm['style']['[id] > .wcpt-tooltip-label'])
  ) {
    $hover_props = array();

    foreach ($elm['style']['[id] > .wcpt-tooltip-label'] as $prop => $val) {
      if (strpos($prop, ':hover') !== false) {
        $hover_props[str_replace(':hover', '', $prop)] = $val;
      }
    }

    $elm['style']['[id].wcpt-open > .wcpt-tooltip-label'] = $hover_props;
  }
  return $elm;
}

// Content overflow scroll
add_filter('wcpt_element', 'wcpt_style__content_overflow_scroll');
function wcpt_style__content_overflow_scroll($elm)
{
  if (
    in_array(
      $elm['type'],
      array(
        'content',
        'excerpt',
        'short_description',
        'variation_content'
      )
    )
  ) {
    if (
      !empty($elm['style']) &&
      !empty($elm['style']['[id]']) &&
      !empty($elm['style']['[id]']['max-height'])
    ) {
      $elm['style']['[id]']['overflow-y'] = 'auto';
    }
  }
  return $elm;
}

// heading row should not be forced to have display: table-row if in list view
add_filter('wcpt_data', 'wcpt_style__list_view_heading_row_display', 10, 2);
function wcpt_style__list_view_heading_row_display($table_data, $context)
{
  if ($context === 'view') {
    foreach (['laptop', 'tablet', 'phone'] as $device) {
      $heading_row_selector = '[container] .wcpt-table .wcpt-heading-row';
      $list_view_selector = '[container].wcpt-list-view';
      if (
        !empty($table_data['style'][$device]) &&
        !empty($table_data['style'][$device][$heading_row_selector])
      ) {
        foreach ($table_data['style'][$device][$heading_row_selector] as $prop => $val) {
          if (
            $prop == 'display' &&
            $val == 'table-row' &&
            !empty($table_data['style'][$device][$list_view_selector]) &&
            !empty($table_data['style'][$device][$list_view_selector]['list_layout_enabled'])
          ) {
            unset($table_data['style'][$device][$heading_row_selector]['display']);
          }
        }
      }
    }
  }

  return $table_data;
}


// Modify table term style selector
add_filter('wcpt_element', 'wcpt_style__modify_term_style_selector');
function wcpt_style__modify_term_style_selector($elm)
{
  if (
    !empty($elm['type']) &&
    in_array(
      $elm['type'],
      array(
        'category',
        'attribute',
        'tags',
        'brand',
        'taxonomy',
      )
    ) &&
    !empty($elm['style']) &&
    !empty($elm['style']['[id] > div:not(.wcpt-term-separator)'])
  ) {
    $elm['style']['[id] > *:not(.wcpt-term-separator)'] = $elm['style']['[id] > div:not(.wcpt-term-separator)'];
  }
  return $elm;
}

// Modify the background color selector for column cells
add_filter('wcpt_parse_style_column_cell_data', 'wcpt_modify_column_cell_background_color_selector');
function wcpt_modify_column_cell_background_color_selector($column_data)
{
  if (
    !empty($column_data['style']) &&
    !empty($column_data['style']['[id]'])
  ) {
    $column_data['style']['[wcpt_id] .wcpt-table tr.wcpt-row > [id]'] = $column_data['style']['[id]'];
    unset($column_data['style']['[id]']);
  }
  return $column_data;
}

// transfer table border to wrapper
add_filter('wcpt_data', 'wcpt_style__table_border_transfer', 10, 2);
function wcpt_style__table_border_transfer($table_data, $context)
{
  if ($context === 'view') {
    foreach (['laptop', 'tablet', 'phone'] as $device) {
      $selector = '[container] .wcpt-table';
      if (
        !empty($table_data['style'][$device]) &&
        !empty($table_data['style'][$device][$selector])
      ) {
        foreach ($table_data['style'][$device][$selector] as $prop => $val) {
          if (strpos($prop, 'border') !== false) {
            $table_data['style'][$device]['[container] .wcpt-table-scroll-wrapper-outer'][$prop] = $val;
          }
        }
        unset($table_data['style'][$device][$selector]);
      }
    }
  }

  return $table_data;
}

// list layout column separator position logic (matches form UI)
// Handles Auto, after_first, after_every, before_last, custom positions for list layout separator
add_action('wcpt_print_styles', 'wcpt_style__list_layout_column_separator_position_fix', 10, 0);
function wcpt_style__list_layout_column_separator_position_fix()
{
  $table_data = wcpt_get_table_data();
  $table_id = $table_data['id'];

  foreach (['laptop', 'tablet', 'phone'] as $device) {
    $selector = '[container].wcpt-list-view';
    if (
      !empty($table_data['style'][$device]) &&
      !empty($table_data['style'][$device][$selector])
    ) {
      $style = $table_data['style'][$device][$selector];

      // Option value for the radio: _column-separator-position-selection
      $position_type = isset($style['_column-separator-position-selection'])
        ? $style['_column-separator-position-selection']
        : '';

      // Custom manual CSV string (e.g. 1,2,-1)
      $custom_index_val = isset($style['_column-separator-position']) ? $style['_column-separator-position'] : '';

      // Determine target column(s) based on position type
      $positions = [];
      if ($position_type === 'after_first') {
        $positions[] = 1;
      } elseif ($position_type === 'between_all') {
        // We'll use a universal selector for all columns except last!
        // Set a CSS selector to all except the last column (for :after)
        $css_selector = ".wcpt-list-view#wcpt-{$table_id} .wcpt-device-{$device} .wcpt-row > td:not(:last-child):after, .wcpt-list-view#wcpt-{$table_id} .wcpt-device-{$device} .wcpt-heading-row > th:not(:last-child):after";
        echo "{$css_selector} {\n  display: block !important;\n}\n";
        continue; // Done for between_all
      } elseif ($position_type === 'before_last') {
        $positions[] = -1;
      } elseif ($position_type === 'custom' && trim($custom_index_val) !== '') {
        // Support multiple column positions custom e.g. 1,2,3,-1
        $positions = array_map('trim', explode(',', $custom_index_val));
      }

      // For each column index, produce the correct selector and display rule

      foreach ($positions as $column) {
        if ($column === '' || (!is_numeric($column) && !ctype_digit(ltrim($column, '-'))))
          continue;
        $column = intval($column);
        if ($column < 0) {
          // Negative: nth-last-child
          $nth_selector = "nth-last-child(" . abs($column) . ")";
          $css_selector = ".wcpt-list-view#wcpt-{$table_id} .wcpt-device-{$device} .wcpt-row > td:{$nth_selector}:before, .wcpt-list-view#wcpt-{$table_id} .wcpt-device-{$device} .wcpt-heading-row > th:{$nth_selector}:before";
        } else {
          // Positive: nth-child
          $nth_selector = "nth-child(" . $column . ")";
          $css_selector = ".wcpt-list-view#wcpt-{$table_id} .wcpt-device-{$device} .wcpt-row > td:{$nth_selector}:after, .wcpt-list-view#wcpt-{$table_id} .wcpt-device-{$device} .wcpt-heading-row > th:{$nth_selector}:after";
        }
        echo "{$css_selector} {\n  display: block !important;\n}\n";
      }
    }
  }
}

// sticky sidebar
add_action('wcpt_print_styles', 'wcpt_style__sticky_sidebar', 10, 0);
function wcpt_style__sticky_sidebar()
{
  $table_data = wcpt_get_table_data();
  $table_id = $table_data['id'];

  if (
    !empty($table_data['style']['navigation']) &&
    !empty($table_data['style']['navigation']['[container] .wcpt-left-sidebar.wcpt-navigation']) &&
    !empty($table_data['style']['navigation']['[container] .wcpt-left-sidebar.wcpt-navigation']['_sticky_enabled'])
  ) {
    $top = 0;
    if (
      !empty($table_data['query']['sc_attrs']['laptop_auto_scroll']) && !empty($table_data['query']['sc_attrs']['laptop_scroll_offset'])
    ) {
      // Cast to int to prevent CSS injection via attacker-controlled sc_attrs (e.g. AJAX).
      $top = (int) $table_data['query']['sc_attrs']['laptop_scroll_offset'];
    }

    echo " #wcpt-{$table_id} .wcpt-left-sidebar.wcpt-navigation {
      position: sticky;
      top: {$top}px;
      overflow-y: auto;
      max-height: calc(100vh - {$top}px);
    } ";
  }
}

// For nav filters, make dropdown heading retain hover props when dropdown menu is hovered
add_filter('wcpt_element', 'wcpt_style__filter_heading_hover');
function wcpt_style__filter_heading_hover($elm)
{
  $heading_selector = '.wcpt-navigation:not(.wcpt-left-sidebar) [id].wcpt-dropdown.wcpt-filter > .wcpt-filter-heading';
  $hover_selector = '.wcpt-navigation:not(.wcpt-left-sidebar) [id].wcpt-dropdown.wcpt-filter:hover > .wcpt-filter-heading';

  if (
    !empty($elm['type']) &&
    in_array(
      $elm['type'],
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
        'rating_filter',
        'range_filter'
      )
    ) &&
    !empty($elm['style']) &&
    !empty($elm['style'][$heading_selector])
  ) {
    $props = array('color', 'background-color', 'border-color');
    foreach ($props as $prop) {
      if (!empty($elm['style'][$heading_selector][$prop . ':hover'])) {
        $val = $elm['style'][$heading_selector][$prop . ':hover'];

        if (empty($elm['style'][$hover_selector])) {
          $elm['style'][$hover_selector] = array();
        }

        $elm['style'][$hover_selector][$prop] = $val;
      }
    }
  }

  return $elm;
}

// Applies text-align mapping to justify-content for flex/inline-flex elements
add_filter('wcpt_element', 'wcpt_style__map_text_align_to_justify_content');
function wcpt_style__map_text_align_to_justify_content($elm)
{
  if (
    empty($elm['style']['[id]'])
  ) {
    return $elm;
  }

  $display = isset($elm['style']['[id]']['display']) ? $elm['style']['[id]']['display'] : '';
  $is_flex = $display === 'flex' || $display === 'inline-flex';

  // forcibly treat compare/quick_view as flex if styles are attached (legacy, fallback)
  if (!$is_flex && !in_array($elm['type'] ?? '', array('compare', 'quick_view')))
    return $elm;

  $text_align = $elm['style']['[id]']['text-align'] ?? '';

  switch ($text_align) {
    case 'right':
      $justify = 'flex-end';
      break;
    case 'center':
      $justify = 'center';
      break;
    case 'justify':
      $justify = 'space-between';
      break;
    case 'left':
    default:
      $justify = 'flex-start';
      break;
  }

  $elm['style']['[id]']['justify-content'] = $justify;
  return $elm;
}

add_filter('wcpt_style_division', 'wcpt_style_division');
function wcpt_style_division($arr)
{
  extract($arr); // $style_division, $division_style_string

  // sidebar
  $sidebar_selector = '[container] .wcpt-left-sidebar.wcpt-navigation';
  if (!empty($style_division[$sidebar_selector])) {

    // width / gap → CSS variables used by the laptop sidebar layout
    if (
      !empty($style_division[$sidebar_selector]['width']) ||
      !empty($style_division[$sidebar_selector]['gap'])
    ) {
      $width = empty($style_division[$sidebar_selector]['width']) ? 250 : (float) $style_division[$sidebar_selector]['width'];
      $gap = empty($style_division[$sidebar_selector]['gap']) ? 30 : (float) $style_division[$sidebar_selector]['gap'];

      ob_start();
      ?>
      [container] .wcpt-navigation-wrapper--has-sidebar {
      --wcpt-sidebar-width: <?php echo (float) $width; ?>px;
      --wcpt-sidebar-gap-from-table: <?php echo (float) $gap; ?>px;
      }
      <?php
      $division_style_string .= ' ' . ob_get_clean() . ' ';
    }

    if (!empty($style_division[$sidebar_selector]['gap'])) {
      unset($style_division[$sidebar_selector]['gap']);
    }

    // position — right sidebar via flex-direction
    if (!empty($style_division[$sidebar_selector]['float'])) {
      $float = $style_division[$sidebar_selector]['float'];
      if ($float == 'right') {
        ob_start();
        ?>
        [container] .wcpt-navigation-wrapper--has-sidebar {
        flex-direction: row-reverse;
        }
        <?php
        $division_style_string .= ' ' . ob_get_clean() . ' ';
      }

      // float is applied via flex layout now
      unset($style_division[$sidebar_selector]['float']);
    }

  }

  // header
  $header_selector = '[container] .wcpt-header.wcpt-navigation';
  if (!empty($style_division[$header_selector])) {
    if (!empty($style_division[$header_selector]['row_gap'])) {
      $row_gap = (float) $style_division[$header_selector]['row_gap'];

      ob_start();
      ?>
      [container] .wcpt-header > .wcpt-filter-row {
      margin: <?php echo esc_attr($row_gap); ?>px 0;
      }
      <?php
      $division_style_string .= ' ' . ob_get_clean() . ' ';

      unset($style_division[$header_selector]['row_gap']);
    }
  }

  // dropdown heading
  // make dropdown heading retain hover props even when dropdown menu is being hovered
  $dropdown_heading_selector = '[container] .wcpt-header.wcpt-navigation .wcpt-dropdown.wcpt-filter > .wcpt-filter-heading';

  $dropdown_heading_active_selector = 'body [container] .wcpt-header.wcpt-navigation .wcpt-dropdown.wcpt-filter.wcpt-filter--active > .wcpt-filter-heading';

  $dropdown_heading_hover_selector = '[container] .wcpt-header.wcpt-navigation .wcpt-dropdown.wcpt-filter:hover > .wcpt-filter-heading';
  $dropdown_heading_open_selector = '[container] .wcpt-header.wcpt-navigation .wcpt-dropdown.wcpt-filter.wcpt-open > .wcpt-filter-heading';


  if (!empty($style_division[$dropdown_heading_selector])) {
    // Search sits beside those headings and should use the same corner radius.
    if (!empty($style_division[$dropdown_heading_selector]['border-radius'])) {
      $search_selector = '[container] .wcpt-header.wcpt-navigation .wcpt-search';
      if (empty($style_division[$search_selector]) || !is_array($style_division[$search_selector])) {
        $style_division[$search_selector] = array();
      }
      $style_division[$search_selector]['border-radius'] = $style_division[$dropdown_heading_selector]['border-radius'];
    }

    $props = array('color', 'background-color', 'border-color');

    // apply :active rules to .wcpt-filter--open as well
    foreach ($props as $prop) {
      if (!empty($style_division[$dropdown_heading_selector][$prop . ':active'])) {
        $val = $style_division[$dropdown_heading_selector][$prop . ':active'];

        // add the prop to dropdown active > heading
        if (empty($style_division[$dropdown_heading_active_selector])) {
          $style_division[$dropdown_heading_active_selector] = array();
        }

        $style_division[$dropdown_heading_active_selector][$prop] = $val;
        unset($style_division[$dropdown_heading_selector][$prop . ':active']);
      }
    }

    // apply :hover rules to .wcpt-open as well
    foreach ($props as $prop) {
      if (!empty($style_division[$dropdown_heading_selector][$prop . ':hover'])) {
        $val = $style_division[$dropdown_heading_selector][$prop . ':hover'];

        // add the prop to dropdown hover > heading
        if (empty($style_division[$dropdown_heading_hover_selector])) {
          $style_division[$dropdown_heading_hover_selector] = array();
        }

        $style_division[$dropdown_heading_hover_selector][$prop] = $val;

        // add the prop to dropdown open > heading
        if (empty($style_division[$dropdown_heading_open_selector])) {
          $style_division[$dropdown_heading_open_selector] = array();
        }

        $style_division[$dropdown_heading_open_selector][$prop] = $val;
      }
    }
  }

  return array(
    'style_division' => $style_division,
    'division_style_string' => $division_style_string
  );
}

?>