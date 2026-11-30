<div class="wcpt-editor-row-option">
  <label>
    <input type="checkbox" wcpt-model-key="heading_enabled" /> 
    Enable checkbox in column heading
  </label>
</div>

<div class="wcpt-editor-row-option" wcpt-model-key="style">
  <div class="wcpt-toggle-options wcpt-row-accordion" wcpt-model-key="[id]">

    <span class="wcpt-toggle-label">
      <?php echo wcpt_icon('paint-brush'); ?>
      Style for Checkbox
      <?php echo wcpt_icon('chevron-down'); ?>
    </span>

    <div class="wcpt-editor-row-option">
      <label>Size</label>
      <input type="text" wcpt-model-key="--wcpt-cart-checkbox-size" placeholder="16px">
    </div>

    <div class="wcpt-editor-row-option">
      <label>Color</label>
      <input type="text" wcpt-model-key="--wcpt-cart-checkbox-color" class="wcpt-color-picker" placeholder="#000">
    </div>

  </div>
</div>

<!-- condition -->
<?php include( 'condition/outer.php' ); ?>
