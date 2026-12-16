<?php $wcpt_license_demo_disabled = defined('WCPT_HIDE_LICENSE_NOTICES') && WCPT_HIDE_LICENSE_NOTICES; ?>
<div class="wcpt-toggle-options" data-wcpt-anchor="pro_license">
  <div class="wcpt-editor-light-heading wcpt-toggle-label">
    PRO version license keys <?php echo wcpt_icon('chevron-down'); ?>
  </div>

  <?php if ($wcpt_license_demo_disabled): ?>
    <p style="margin: 16px 24px 8px; font-size: 14px; font-weight: 700;">
      <?php wcpt_icon('lock', '', 'margin-right: 6px;'); ?>
      Disabled on demo trial site.
    </p>
  <?php endif; ?>

  <div <?php echo $wcpt_license_demo_disabled ? 'inert style="opacity: 0.45; pointer-events: none; user-select: none;"' : ''; ?>>
    <!-- license key manager react app -->
    <div class="wcpt-editor-row-option" wcpt-model-key="pro_license_v2" wcpt-controller="pro_license_v2"
      wcpt-react-app="license_key_manager"
      data-wcpt-nonce="<?php echo esc_attr(wp_create_nonce('wcpt')); ?>"
      wcpt-react-app-props='<?php echo json_encode(array("pluginServerUrl" => "https://pro.wcproducttable.com")); ?>'>
    </div>
    <div style="margin: 1em 0 5px 24px; font-size: 16px;">
      ℹ️ For troubleshooting see <a href="https://wcproducttable.notion.site/FAQs-f624e13d0d274a08ba176a98d6d79e1f"
        target="_blank">plugin FAQs</a> → PRO license
    </div>
  </div>
</div>
