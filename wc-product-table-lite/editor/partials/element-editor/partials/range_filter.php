<!-- source -->
<div class="wcpt-editor-row-option">
  <label>Source</label>
  <label>
    <input type="radio" wcpt-model-key="source" value="custom_field" />
    Custom field
  </label>
  <label>
    <input type="radio" wcpt-model-key="source" value="attribute" />
    Attribute
  </label>
  <label>
    <input type="radio" wcpt-model-key="source" value="price" />
    Price
  </label>
</div>

<!-- custom field -->
<div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="source"
  wcpt-condition-val="custom_field">
  <label>
    Custom field name
    <small>The meta key that stores the number, for example <em>length</em>.</small>
  </label>
  <input type="text" wcpt-model-key="field_name" />
</div>

<!-- attribute -->
<div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="source"
  wcpt-condition-val="attribute">
  <label>
    Attribute
    <small>Only global attributes are supported. Only numeric term names are used, so a term such as "Large" is
      ignored.</small>
  </label>
  <?php
  $attributes = wc_get_attribute_taxonomies();
  if (empty($attributes)) {
    echo '<div class="wcpt-notice">There are no WooCommerce attributes on this site.</div>';
  }
  ?>
  <select class="<?php echo empty($attributes) ? 'wcpt-hide' : ''; ?>" wcpt-model-key="attribute_name">
    <option value="">Select an attribute</option>
    <?php
    if (!empty($attributes)) {
      foreach ($attributes as $attribute) {
        ?>
        <option value="<?php echo esc_attr($attribute->attribute_name); ?>">
          <?php echo esc_html($attribute->attribute_label); ?>
        </option>
        <?php
      }
    }
    ?>
  </select>
</div>

<!-- heading -->
<div class="wcpt-editor-row-option">
  <label>
    Heading
    <small>Leave empty to use the field name, attribute label, or “Price”. You can use [attribute] for an attribute
      source.</small>
  </label>
  <div wcpt-block-editor wcpt-be-add-element-partial="add-navigation-filter-heading-element" wcpt-model-key="heading"
    wcpt-be-add-row="0"></div>
</div>

<?php
$wcpt_nav_filter_display_heading_separate_line = true;
$wcpt_nav_filter_display_skip_buttons = true;
require('nav_filter_display_type.php');
?>

<?php require('heading_format__op_selected.php'); ?>

<div class="wcpt-editor-row-option">
  <label>"Show any" option label</label>
  <input type="text" wcpt-model-key="show_all_label" placeholder="Any" />
</div>

<!-- preset ranges -->
<div class="wcpt-editor-row-option">
  <label class="wcpt-editor-options-heading">Preset ranges
    <small>Optional. Leave this empty to show only the slider.</small>
  </label>

</div>

<div class="wcpt-editor-row-option wcpt-range-options-rows-wrapper" wcpt-model-key="range_options">
  <div class="wcpt-editor-row wcpt-editor-range-options-row wcpt-editor-custom-label-setup"
    wcpt-controller="range_options" wcpt-model-key="[]" wcpt-model-key-index="0" wcpt-row-template="range_filter_option"
    wcpt-initial-data="range_filter_option">

    <div class="wcpt-editor-row-option">
      <label>Min</label>
      <input type="number" wcpt-model-key="min" />
    </div>

    <div class="wcpt-editor-row-option">
      <label>Max</label>
      <input type="number" wcpt-model-key="max" />
    </div>

    <div class="wcpt-tabs">
      <div class="wcpt-tab-triggers">
        <div class="wcpt-tab-trigger">Label</div>
        <div class="wcpt-tab-trigger" wcpt-can-disable>Custom clear label</div>
      </div>

      <div class="wcpt-tab-content">
        <div class="wcpt-editor-row-option">
          <div wcpt-model-key="label" class="wcpt-term-relabel-editor" wcpt-block-editor="" wcpt-be-add-row="0"></div>
        </div>
      </div>

      <div class="wcpt-tab-content">
        <div class="wcpt-editor-row-option">
          <input type="text" wcpt-model-key="clear_label" placeholder="[filter]: [option]" />
        </div>
      </div>
    </div>

    <?php wcpt_corner_options(); ?>
  </div>

  <button class="wcpt-button" wcpt-add-row-template="range_filter_option">
    Add a preset
  </button>
</div>

<!-- slider -->
<div class="wcpt-editor-row-option">
  <label class="wcpt-editor-options-heading">Slider</label>
</div>

<div class="wcpt-editor-row-option">
  <label>Min permitted value</label>
  <input type="number" wcpt-model-key="min" />
</div>

<div class="wcpt-editor-row-option">
  <label>Max permitted value</label>
  <input type="number" wcpt-model-key="max" />
</div>

<div class="wcpt-editor-row-option">
  <label>Step</label>
  <input type="number" wcpt-model-key="step" placeholder="1" min="0" />
</div>

<div class="wcpt-editor-row-option">
  <label>Label for "Min" placeholder</label>
  <input type="text" wcpt-model-key="min_label" />
</div>

<div class="wcpt-editor-row-option">
  <label>Label for "Max" placeholder</label>
  <input type="text" wcpt-model-key="max_label" />
</div>

<div class="wcpt-editor-row-option">
  <label>Label for "to"</label>
  <input type="text" wcpt-model-key="to_label" />
</div>

<div class="wcpt-editor-row-option">
  <label>Label for "Go"</label>
  <input type="text" wcpt-model-key="go_label" />
</div>

<div class="wcpt-editor-row-option">
  <label>Clear label when both values are set</label>
  <input type="text" wcpt-model-key="min_max_clear_label" placeholder="[filter]: [min] – [max]" />
</div>

<div class="wcpt-editor-row-option">
  <label>Clear label when no minimum is entered</label>
  <input type="text" wcpt-model-key="no_min_clear_label" placeholder="[filter]: up to [max]" />
</div>

<div class="wcpt-editor-row-option">
  <label>Clear label when no maximum is entered</label>
  <input type="text" wcpt-model-key="no_max_clear_label" placeholder="[filter]: [min]+" />
</div>

<div class="wcpt-editor-row-option" wcpt-panel-condition="prop" wcpt-condition-prop="position"
  wcpt-condition-val="left_sidebar">
  <label>
    <input type="checkbox" wcpt-model-key="accordion_always_open" /> Keep filter open by default in sidebar
  </label>
</div>

<?php include('style/filter.php'); ?>