<!-- hide last -->
<div class="wcpt-editor-row-option">
  <label>
    <input type="checkbox" wcpt-model-key="hide_last" />
    Hide if last item in the row
  </label>
</div>

<!-- hide first -->
<div class="wcpt-editor-row-option">
  <label>
    <input type="checkbox" wcpt-model-key="hide_first" />
    Hide if first item in the row
  </label>
</div>

<div class="wcpt-editor-row-option">
  <label>
    HTML class
    <small>Optional class for the element</small>
  </label>
  <input type="text" wcpt-model-key="html_class" />
</div>

<div class="wcpt-editor-row-option" wcpt-model-key="style">
  <div class="wcpt-toggle-options wcpt-row-accordion" wcpt-model-key="[id]">

    <span class="wcpt-toggle-label">
      <?php echo wcpt_icon('paint-brush'); ?>
      Style for Line Separator
      <?php echo wcpt_icon('chevron-down'); ?>
    </span>

    <!-- gap above -->
    <div class="wcpt-editor-row-option">
      <label>Gap above</label>
      <input type="text" wcpt-model-key="--wcpt-line-separator-gap-above" class="wcpt-margin-input-force-full-width" placeholder="6px">
    </div>

    <!-- gap below -->
    <div class="wcpt-editor-row-option">
      <label>Gap below</label>
      <input type="text" wcpt-model-key="--wcpt-line-separator-gap-below" class="wcpt-margin-input-force-full-width" placeholder="6px">
    </div>

    <!-- height / thickness -->
    <div class="wcpt-editor-row-option">
      <label>Line thickness</label>
      <input type="text" wcpt-model-key="--wcpt-line-separator-height" placeholder="2px">
    </div>

    <!-- border style -->
    <div class="wcpt-editor-row-option">
      <label>Border style</label>
      <select wcpt-model-key="--wcpt-line-separator-border-style">
        <option value="">Auto</option>
        <option value="solid">Solid</option>
        <option value="dashed">Dashed</option>
        <option value="dotted">Dotted</option>
        <option value="none">None</option>
      </select>
    </div>

    <!-- line color -->
    <div class="wcpt-editor-row-option">
      <label>Line color</label>
      <input type="text" wcpt-model-key="--wcpt-line-separator-background-color" class="wcpt-color-picker">
    </div>

    <!-- border-radius -->
    <div class="wcpt-editor-row-option">
      <label>Border radius</label>
      <input type="text" wcpt-model-key="--wcpt-line-separator-border-radius" placeholder="6px">
    </div>

  </div>
</div>