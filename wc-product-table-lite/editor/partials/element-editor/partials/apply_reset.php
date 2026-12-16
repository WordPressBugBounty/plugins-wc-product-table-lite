<!-- apply label -->
<div class="wcpt-editor-row-option">
  <label>
    Apply label
    <small>Leave empty to hide 'Apply' button</small>
  </label>
  <div wcpt-model-key="apply_label" wcpt-block-editor="" wcpt-be-add-row="0"></div>
</div>

<div class="wcpt-editor-row-option">
  <label>
    <input type="checkbox" wcpt-model-key="apply_plain_text">
    Show Apply as plain text
    <small>Removes the button background, border, and shadow from Apply.</small>
  </label>
</div>

<!-- reset label -->
<div class="wcpt-editor-row-option">
  <label>
    Reset label
    <small>Leave empty to hide 'Reset' button</small>
  </label>
  <div wcpt-model-key="reset_label" wcpt-block-editor="" wcpt-be-add-row="0"></div>
</div>

<div class="wcpt-editor-row-option">
  <label>
    <input type="checkbox" wcpt-model-key="reset_plain_text">
    Show Reset as plain text
    <small>Removes the button background, border, and shadow from Reset.</small>
  </label>
</div>

<div class="wcpt-editor-row-option">
  <label>HTML Class</label>
  <input type="text" wcpt-model-key="html_class" />
</div>

<div class="wcpt-editor-row-option" wcpt-model-key="style">

  <!-- style for apply -->
  <div class="wcpt-editor-row-option">
    <div class="wcpt-toggle-options wcpt-row-accordion" wcpt-model-key="[id] .wcpt-apply">

      <span class="wcpt-toggle-label">
        <?php echo wcpt_icon('paint-brush'); ?>
        Style for Apply
        <?php echo wcpt_icon('chevron-down'); ?>
      </span>

      <?php require('style/common-props.php'); ?>

    </div>
  </div>

  <!-- style for reset -->
  <div class="wcpt-editor-row-option">
    <div class="wcpt-toggle-options wcpt-row-accordion" wcpt-model-key="[id] .wcpt-reset">

      <span class="wcpt-toggle-label">
        <?php echo wcpt_icon('paint-brush'); ?>
        Style for Reset
        <?php echo wcpt_icon('chevron-down'); ?>
      </span>

      <?php require('style/common-props.php'); ?>
      </div>
  </div>
  
</div>