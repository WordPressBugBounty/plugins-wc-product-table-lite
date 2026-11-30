<?php
/**
 * Shared nav filter display options.
 *
 * Optional flags (set before include):
 * - $wcpt_nav_filter_display_heading_separate_line = true  (price / custom field)
 * - $wcpt_nav_filter_display_skip_option_layout = true     (date picker — no option list)
 * - $wcpt_nav_filter_display_skip_buttons = true          (range filter — no button row)
 * - $wcpt_nav_filter_show_more = true                      (term-style filters)
 * - $wcpt_nav_filter_plain_text_header = true              (unwrap dropdown header)
 */
if (!isset($wcpt_nav_filter_display_heading_separate_line)) {
  $wcpt_nav_filter_display_heading_separate_line = false;
}
if (!isset($wcpt_nav_filter_display_skip_option_layout)) {
  $wcpt_nav_filter_display_skip_option_layout = false;
}
if (!isset($wcpt_nav_filter_display_skip_buttons)) {
  $wcpt_nav_filter_display_skip_buttons = false;
}
if (!isset($wcpt_nav_filter_show_more)) {
  $wcpt_nav_filter_show_more = false;
}
if (!isset($wcpt_nav_filter_plain_text_header)) {
  $wcpt_nav_filter_plain_text_header = false;
}
?>

<!-- display type (header + sidebar) -->
<div class="wcpt-editor-row-option wcpt-nav-filter-display-type" wcpt-panel-condition="prop" wcpt-condition-prop="position"
  wcpt-condition-val="header||left_sidebar">
  <label>Display type</label>
  <select wcpt-model-key="display_type">
    <option value="dropdown">Dropdown</option>
    <option value="combobox">Combobox</option>
    <?php if (!$wcpt_nav_filter_display_skip_buttons): ?>
      <option value="row">Buttons</option>
    <?php endif; ?>
  </select>
  <small wcpt-panel-condition="prop" wcpt-condition-prop="position" wcpt-condition-val="left_sidebar">
    In the sidebar, Dropdown is an accordion list. Combobox keeps a floating menu.<?php if (!$wcpt_nav_filter_display_skip_buttons): ?> Buttons shows options as inline
    buttons.<?php endif; ?>
  </small>
</div>

<!-- combobox placeholder -->
<div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="position"
  wcpt-condition-val="header||left_sidebar">
  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="display_type"
    wcpt-condition-val="combobox">
    <label>
      Combobox placeholder
      <small>Shown inside the closed dropdown before an option is selected. The Heading field is placed above the
        dropdown.</small>
    </label>
    <input type="text" wcpt-model-key="combobox_placeholder" placeholder="Select...">
  </div>
</div>

<!-- open menu on (dropdown / combobox) — header only; sidebar uses click -->
<div class="wcpt-editor-row-option wcpt-nav-filter-open-menu" wcpt-panel-condition="prop" wcpt-condition-prop="position"
  wcpt-condition-val="header">
  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="display_type"
    wcpt-condition-val="dropdown||combobox">
    <label>
      Open menu on
      <small>Hover opens the menu when the pointer enters the control. Click opens only when the control is
        clicked. Touch devices always use click.</small>
    </label>
    <select wcpt-model-key="open_menu_on">
      <option value="hover">Hover (default)</option>
      <option value="click">Click</option>
    </select>
  </div>
</div>

<?php if ($wcpt_nav_filter_plain_text_header): ?>
  <!-- plain text header -->
  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="display_type"
    wcpt-condition-val="dropdown">
    <label>
      <input type="checkbox" wcpt-model-key="plain_text_header">
      Show dropdown header as plain text
      <small>Removes the button background, border, and shadow from the closed header. The menu still opens, and
        filtering works the same way.</small>
    </label>
  </div>
<?php endif; ?>

<?php if ($wcpt_nav_filter_display_heading_separate_line): ?>
  <!-- heading separate line -->
  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="position"
    wcpt-condition-val="header||left_sidebar">
    <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="display_type"
      wcpt-condition-val="row">
      <label>
        <input type="checkbox" wcpt-model-key="heading_separate_line" />
        Show heading in separate line above
      </label>
    </div>
  </div>
<?php endif; ?>

<?php if (!$wcpt_nav_filter_display_skip_option_layout): ?>

  <!-- option columns: header (any display type) -->
  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="position"
    wcpt-condition-val="header">
    <label>
      Show option in columns
      <small>Arrange filter options in multiple columns. Choose No for a single
        list.</small>
    </label>
    <select wcpt-model-key="option_columns">
      <option value="1">No</option>
      <option value="2">2 columns</option>
      <option value="3">3 columns</option>
    </select>
  </div>

  <!-- option columns: sidebar (dropdown / combobox / buttons) -->
  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="position"
    wcpt-condition-val="left_sidebar">
    <label>
      Show option in columns
      <small>Arrange filter options in multiple columns. Choose No for a single
        list.</small>
    </label>
    <select wcpt-model-key="option_columns">
      <option value="1">No</option>
      <option value="2">2 columns</option>
      <option value="3">3 columns</option>
    </select>
  </div>

  <!-- hide checkbox / radio — dropdown, combobox, and buttons -->
  <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="position"
    wcpt-condition-val="header||left_sidebar">
    <label>
      <input type="checkbox" wcpt-model-key="hide_option_input" />
      Hide checkbox / radio control on each option
      <small>Options still toggle when clicked; only the control is hidden.</small>
    </label>
  </div>

  <?php if ($wcpt_nav_filter_show_more): ?>
    <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="position"
      wcpt-condition-val="header||left_sidebar">
      <label>
        <input type="checkbox" wcpt-model-key="show_more_enabled" />
        Limit how many options are shown
        <small>Used for button rows and the sidebar accordion. Dropdown and combobox menus always list every
          option.</small>
      </label>
    </div>

    <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="show_more_enabled"
      wcpt-condition-val="true">
      <label>
        Options to show first
        <small>Further options stay behind Show more. A selected option past this number stays visible.</small>
      </label>
      <input type="number" wcpt-model-key="show_more_count" placeholder="7" min="1" />
    </div>

    <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="show_more_enabled"
      wcpt-condition-val="true">
      <label>Show more label</label>
      <input type="text" wcpt-model-key="show_more_label" placeholder="+ Show more" />
    </div>

    <div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="show_more_enabled"
      wcpt-condition-val="true">
      <label>Show less label</label>
      <input type="text" wcpt-model-key="show_less_label" placeholder="- Show less" />
    </div>
  <?php endif; ?>

<?php endif; ?>

<?php
unset(
  $wcpt_nav_filter_display_heading_separate_line,
  $wcpt_nav_filter_display_skip_option_layout,
  $wcpt_nav_filter_display_skip_buttons,
  $wcpt_nav_filter_show_more,
  $wcpt_nav_filter_plain_text_header
);
?>