<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit; // Exit if accessed directly.
}

echo '<span class="wcpt-dot ' . $html_class . ( ! empty( $hide_last ) ? ' wcpt-dot--hide-last' : '' ) . ( ! empty( $hide_first ) ? ' wcpt-dot--hide-first' : '' ) . '">⋅</span>';
