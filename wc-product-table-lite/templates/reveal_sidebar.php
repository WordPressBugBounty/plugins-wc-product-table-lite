<?php
if (!defined('ABSPATH')) {
	exit;
}
$reveal_classes = 'wcpt-reveal-sidebar';
if (!empty($html_class)) {
	$reveal_classes .= ' ' . $html_class;
}
if (!empty($plain_text_header)) {
	$reveal_classes .= ' wcpt-reveal-sidebar--plain-header';
}
?>
<div
	class="<?php echo esc_attr($reveal_classes); ?>"
	aria-expanded="false"
>
	<?php echo !empty($label) ? wcpt_parse_2($label) : 'Show Filters'; ?>
</div>
