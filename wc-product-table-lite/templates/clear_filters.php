<?php
if (!defined('ABSPATH')) {
	exit;
}
// no relevant user filter set
$wcpt_sbc_fast_shell = !empty($GLOBALS['wcpt_sbc_clear_filters_shell']);
$table_id = isset($GLOBALS['wcpt_table_data']['id']) ? (string) $GLOBALS['wcpt_table_data']['id'] : '';
$wcpt_clear_shell_args = array(
	'html_class' => isset($html_class) ? $html_class : '',
	'reset_label' => isset($reset_label) ? $reset_label : '',
	'applied_label' => isset($applied_filters_label) ? $applied_filters_label : '',
	'hide_clear_all' => !empty($hide_clear_all),
	'filter_display' => isset($filter_display) ? $filter_display : '',
	'border_and_padding' => !empty($border_and_padding),
);

if (empty($_GET)) {
	if (!$wcpt_sbc_fast_shell) {
		return;
	}
} else {
	$render = false;
	// These GET suffixes are table state / non-clearable controls — they must not
	// wake the clear-filters UI. Actual printing still only happens if chips exist.
	$skip_variables = apply_filters(
		'wcpt_clear_filter_skip_variables',
		array(
			'orderby',
			'on_sale',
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
	foreach ($_GET as $key => $val) {
		if (
			empty($val) ||
			(is_array($val) && !implode($val)) ||
			(strlen($key) < (strlen($table_id) + 2)) || // key too short to be filter
			in_array(substr($key, strlen($table_id) + 1), $skip_variables, true) ||
			(
				substr($key, strlen($table_id) + 1) == 'product_cat' &&
				!empty($_GET['wcpt_category_redirect'])
			)
		) {
			continue;
		}
		if (substr($key, 0, strlen($table_id)) == $table_id) {
			$render = true;
			break;
		}
	}

	if (!$render && !$wcpt_sbc_fast_shell) {
		return;
	}
}

if (empty($GLOBALS['wcpt_nav_later_flag'])) {
	// defer this elm post $nav, to its filter hook
	$placeholder = '{' . $elm_tpl . '-' . rand(0, 10000) . '}';
	$GLOBALS['wcpt_nav_later'][] = array(
		'placeholder' => $placeholder,
		'element' => $element,
		'elm_tpl' => $elm_tpl,
		'elm_type' => $elm_type,
		'product' => $product,
	);
	echo $placeholder;

	return;
}

if (
	empty($GLOBALS['wcpt_user_filters']) ||
	(count($GLOBALS['wcpt_user_filters']) == 1 && $GLOBALS['wcpt_user_filters'][0]['filter'] == 'orderby')
) {
	if ($wcpt_sbc_fast_shell) {
		wcpt_print_fast_clear_filters_shell($wcpt_clear_shell_args);
	}
	return;
}

ob_start();

foreach ($GLOBALS['wcpt_user_filters'] as $filter_info) {

	if (
		(empty($filter_info['values'])) ||
		$filter_info['filter'] == 'orderby' ||
		($filter_info['filter'] == 'price_range' && empty($filter_info['min_price']) && empty($filter_info['max_price']))
	) {
		continue;
	}

	foreach ($filter_info['values'] as $key => $option) {
		if ($option === null) {
			continue;
		}

		if (
			empty($filter_info['category_redirect']) &&
			(
				!empty($filter_info['clear_labels_2']) ||
				!empty($filter_info['clear_label'])
			)
		) {

			?>
			<div class="wcpt-clear-filter" data-wcpt-filter="<?php echo esc_attr($filter_info['filter']); ?>"
				data-wcpt-taxonomy="<?php echo isset($filter_info['taxonomy']) ? esc_attr($filter_info['taxonomy']) : ''; ?>"
				data-wcpt-meta-key="<?php echo isset($filter_info['meta_key']) ? wcpt_esc_visitor_attr($filter_info['meta_key']) : ''; ?>"
				data-wcpt-value="<?php echo wcpt_esc_visitor_attr($option); ?>" <?php
					 if ($filter_info['filter'] == 'search') {
						 $name = $table_id . '_search_' . ($key + 1);
						 echo 'data-wcpt-search-name="' . esc_attr($name) . '"';
					 }
					 ?>>

				<!-- x icon -->
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
					stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-x">
					<line x1="18" y1="6" x2="6" y2="18"></line>
					<line x1="6" y1="6" x2="18" y2="18"></line>
				</svg>

				<?php
				if (
					!empty($filter_info['clear_labels_2']) &&
					!empty($filter_info['clear_labels_2'][$option])
				) {
					wcpt_print_clear_filter_label($filter_info['clear_labels_2'][$option]);

				} else {
					if (in_array($filter_info['filter'], array('attribute', 'category', 'taxonomy'))) {
						$term = get_term_by('term_taxonomy_id', $option);
						$label = $term ? $term->name : $option;
					} else {
						$label = $option;
					}

					wcpt_print_clear_filter_label(
						$filter_info['clear_label'] . ' : ' . $label
					);
				}
				?>

			</div>
			<?php

		}
	}

}


if (empty($html_class)) {
	$html_class = '';
}

if (empty($border_and_padding)) {
	$html_class .= ' wcpt-clear-filters-wrapper--no-border-and-padding';
}

$filter_display = (!empty($filter_display) && $filter_display === 'plain_text') ? 'plain_text' : 'buttons';
$html_class .= ' wcpt-clear-filters--' . $filter_display;

$markup = trim(ob_get_clean());
if ($markup) {
	if (empty($reset_label)) {
		$reset_label = 'Clear all';
	}

	$applied_label = isset($applied_filters_label) ? trim((string) $applied_filters_label) : '';
	?>
	<div class="wcpt-clear-filters-wrapper <?php echo esc_attr($html_class); ?>">
		<?php if (empty($hide_clear_all)): ?>
			<a href="javascript:void(0)" class="wcpt-clear-all-filters wcpt-small-device-only">
				<?php echo wcpt_icon('rotate-ccw'); ?>
				<?php echo $reset_label; ?></a>
		<?php endif; ?>
		<?php if ($applied_label !== ''): ?>
			<span class="wcpt-clear-filters-label"><?php echo esc_html($applied_label); ?></span>
		<?php endif; ?>
		<?php echo $markup; ?>
		<?php if (empty($hide_clear_all)): ?>
			<a href="javascript:void(0)" class="wcpt-clear-all-filters wcpt-big-device-only">
				<?php echo wcpt_icon('rotate-ccw'); ?>
				<?php echo $reset_label; ?></a>
		<?php endif; ?>
	</div>
	<?php
} elseif ($wcpt_sbc_fast_shell) {
	wcpt_print_fast_clear_filters_shell($wcpt_clear_shell_args);
}
?>
