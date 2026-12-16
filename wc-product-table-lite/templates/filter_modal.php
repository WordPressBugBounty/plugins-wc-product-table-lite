<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$override = ! empty( $display_mode ) ? $display_mode : 'global';
$effective_layout = function_exists( 'wcpt_nav_modal_resolve_filter_layout' )
	? wcpt_nav_modal_resolve_filter_layout( $override )
	: 'dropdown';
?>
<a 
	class="wcpt-rn-button wcpt-rn-filter <?php echo $html_class;?>" 
	href="javascript:void(0)" 
	data-wcpt-modal="filter"
	data-wcpt-filter-modal-display="<?php echo esc_attr( $effective_layout ); ?>"
>
	<?php echo wcpt_parse_2( $label ); ?>
</a>
