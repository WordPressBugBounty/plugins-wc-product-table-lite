<?php
if (!defined('ABSPATH')) {
	exit; // Exit if accessed directly.
}

// Replaced after the product loop, including when the navigation is served
// from cache and this template is not parsed again.
add_filter('wcpt_markup', 'wcpt_pagination_markup__header', 100, 1);
?>
{{wcpt_pagination}}
