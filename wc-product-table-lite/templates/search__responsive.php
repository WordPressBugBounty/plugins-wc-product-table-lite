<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$html_class = ! empty( $html_class ) ? $html_class : '';
$heading_mode = ! empty( $heading_mode ) ? $heading_mode : 'keep';
$placeholder_mode = ! empty( $placeholder_mode ) ? $placeholder_mode : 'keep';
$heading = isset( $heading ) ? $heading : '';
$placeholder = isset( $placeholder ) ? $placeholder : '';

if ( ! in_array( $heading_mode, array( 'keep', 'hide', 'change' ), true ) ) {
	$heading_mode = 'keep';
}
if ( ! in_array( $placeholder_mode, array( 'keep', 'change' ), true ) ) {
	$placeholder_mode = 'keep';
}
?>
<div
	class="wcpt-responsive-search <?php echo esc_attr( $html_class ); ?>"
	data-wcpt-responsive-search
	data-wcpt-heading-mode="<?php echo esc_attr( $heading_mode ); ?>"
	data-wcpt-heading="<?php echo esc_attr( $heading ); ?>"
	data-wcpt-placeholder-mode="<?php echo esc_attr( $placeholder_mode ); ?>"
	data-wcpt-placeholder="<?php echo esc_attr( $placeholder ); ?>"
></div>
