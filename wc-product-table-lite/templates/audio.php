<?php
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if( $custom_field ){
  $src = get_post_meta( $product->get_id(), $custom_field, true );
  echo wcpt_expand_owner_shortcodes('[audio src="' . esc_url($src) . '"]');
}
