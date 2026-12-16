jQuery(function ($) {
  dominator_ui.controllers.search_rules = function ($elm, data, e) {
    if (undefined !== data.enabled) {
      if (data.enabled) {
        $elm.addClass("wcpt-search-enabled");
        $elm.removeClass("wcpt-search-disabled");
      } else {
        $elm.addClass("wcpt-search-disabled");
        $elm.removeClass("wcpt-search-enabled");
      }
    }

    if (undefined !== data.items) {
      var total_enabled = 0;

      $.each(data.items, function (index, item) {
        if (item && item.enabled) {
          ++total_enabled;
        }
      });

      $elm
        .children(".wcpt-search__enabled-count")
        .text(total_enabled + " / " + data.items.length)
        .removeClass(
          "wcpt-search__enabled-count--all wcpt-search__enabled-count--none",
        );

      if (data.items.length == total_enabled) {
        $elm
          .children(".wcpt-search__enabled-count")
          .addClass("wcpt-search__enabled-count--all");
      } else if (!total_enabled) {
        $elm
          .children(".wcpt-search__enabled-count")
          .addClass("wcpt-search__enabled-count--none");
      }

      $(
        ".wcpt-search__enable-all, .wcpt-search__disable-all",
        $elm,
      ).removeClass("wcpt-search__disable");

      if (total_enabled == data.items.length) {
        $(".wcpt-search__enable-all", $elm).addClass("wcpt-search__disable");
      }

      if (!total_enabled) {
        $(".wcpt-search__disable-all", $elm).addClass("wcpt-search__disable");
      }
    }

    if (e) {
      // get
    } else {
      // set
      $(".wcpt-search__enable-all, .wcpt-search__disable-all", $elm)
        .off("click.dom_ui")
        .on("click.dom_ui", function (e) {
          e.preventDefault();

          if ($(e.target).hasClass("wcpt-search__disable")) {
            return;
          }

          $.each(data.items, function (index, item) {
            item.enabled = $(e.target).hasClass("wcpt-search__enable-all");
          });
          dominator_ui.init($elm, data);
        });
    }
  };

  dominator_ui.controllers.responsive_navigation = function ($elm, data, e) {
    if (!data) return;

    $.each(data, function (index, row) {
      if (!row.elements) return;
      $.each(row.elements, function (index, element) {
        element.position = "responsive";
      });
    });
  };

  dominator_ui.controllers.laptop_navigation = function ($elm, data, e) {
    var filters = [];

    // ensure header
    if (typeof data.header === "undefined") {
      data.header = {
        rows: [],
      };
    }

    // ensure the correct 'position' for left_sidebar elements
    if (data.header.rows.length) {
      // each header row
      $.each(data.header.rows, function (index, row) {
        $.each(row.columns, function (c_index, column) {
          if (
            column.template &&
            typeof column.template[0] !== "undefined" &&
            column.template[0].elements &&
            column.template[0].elements.length
          ) {
            $.each(column.template[0].elements, function (index, filter) {
              filters.push($.extend({}, filter));
              var header_changed = false;
              if (
                typeof filter.position == "undefined" ||
                filter.position === "left_sidebar"
              ) {
                filter.position = "header"; // upward change
                header_changed = true;
              }
              if (
                filter.type === "range_filter" &&
                filter.display_type === "row"
              ) {
                filter.display_type = "dropdown";
                header_changed = true;
              }
              if (header_changed) {
                $('[data-id="' + filter.id + '"]').data(
                  "wcpt-data",
                  $.extend({}, filter),
                ); // change on block element
              }
            });
          }
        });
      });
    }

    // ensure left_sidebar
    if (typeof data.left_sidebar === "undefined") {
      data.left_sidebar = [];
    }

    // ensure the correct 'position' for left_sidebar elements
    if (
      data.left_sidebar.length &&
      data.left_sidebar[0] &&
      data.left_sidebar[0].elements &&
      data.left_sidebar[0].elements.length
    ) {
      $.each(data.left_sidebar[0].elements, function (index, filter) {
        filters.push($.extend({}, filter));
        var sidebar_changed = false;
        if (
          typeof filter.position == "undefined" ||
          filter.position === "header"
        ) {
          filter.position = "left_sidebar"; // upward change
          sidebar_changed = true;
        }
        // BC: older tables stored display_type=row for sidebar filters that
        // were always rendered as accordion. Align editor with front-end
        // unless sidebar_display opts into real row-of-buttons.
        if (
          filter.display_type === "row" &&
          (!filter.sidebar_display || filter.type === "range_filter")
        ) {
          filter.display_type = "dropdown";
          sidebar_changed = true;
        }
        if (sidebar_changed) {
          $('[data-id="' + filter.id + '"]').data(
            "wcpt-data",
            $.extend({}, filter),
          ); // change on block element
        }
      });
    }

    // detect duplicate filters
    var errors = [],
      multi_permitted = [
        "attribute_filter",
        "custom_field_filter",
        "taxonomy_filter",
        "html",
        "line_separator",
        "stick_separator__nav",
        "search",
        "html",
        "text",
        "icon",
        "space",
        "tooltip",
        "media_image",
        "apply_reset",
        "date_picker_filter",
        "range_filter",
      ],
      used_singular_filters = {},
      used_attribute_filters = {},
      used_custom_field_filters = {},
      used_taxonomy_filters = {};

    $.each(filters, function (index, filter) {
      if (!filter.type) {
        return; // continue;
      }

      if ($.inArray(filter.type, multi_permitted) === -1) {
        if (typeof used_singular_filters[filter.type] === "undefined") {
          used_singular_filters[filter.type] = 1;
        } else {
          used_singular_filters[filter.type] =
            used_singular_filters[filter.type] + 1;
        }
      } else {
        // multiple instances allowed for these filters but not with same settings
        switch (filter.type) {
          case "attribute_filter":
            if (typeof filter.attribute_name !== "undefined") {
              if (
                typeof used_attribute_filters[filter.attribute_name] ===
                "undefined"
              ) {
                used_attribute_filters[filter.attribute_name] = 1;
              } else {
                used_attribute_filters[filter.attribute_name] =
                  used_attribute_filters[filter.attribute_name] + 1;
              }
            }

            break;

          case "custom_field_filter":
            if (typeof filter.field_name !== "undefined") {
              if (
                typeof used_custom_field_filters[filter.field_name] ===
                "undefined"
              ) {
                used_custom_field_filters[filter.field_name] = 1;
              } else {
                used_custom_field_filters[filter.field_name] =
                  used_custom_field_filters[filter.field_name] + 1;
              }
            }

            break;

          case "taxonomy_filter":
            if (typeof filter.taxonomy !== "undefined") {
              if (
                typeof used_taxonomy_filters[filter.taxonomy] === "undefined"
              ) {
                used_taxonomy_filters[filter.taxonomy] = 1;
              } else {
                used_taxonomy_filters[filter.taxonomy] =
                  used_taxonomy_filters[filter.taxonomy] + 1;
              }
            }

            break;

          default:
        }
      }
    });

    // gather singular filter errors
    $.each(used_singular_filters, function (filter, count) {
      if (count > 1) {
        switch (filter) {
          case "download_csv":
            filter = "Download CSV";
            break;

          default:
            filter = (filter.charAt(0).toUpperCase() + filter.slice(1)).replace(
              /_/g,
              " ",
            ); // uppercase first char and replace _ with space
        }

        errors.push(
          'You are using "' +
            filter +
            '" ' +
            count +
            " times. Please use this element only once to avoid errors.",
        );
      }
    });

    // gather attribute filter errors
    // $.each(used_attribute_filters, function (attribute_name, count) {
    //   if (count > 1) {
    //     errors.push(
    //       'You are using the "Attribute filter" with the attribute "' +
    //         attribute_name +
    //         '" ' +
    //         count +
    //         " times. Please use this element only once to avoid errors.",
    //     );
    //   }
    // });

    // gather custom field filter errors
    // $.each(used_custom_field_filters, function (field_name, count) {
    //   if (count > 1) {
    //     errors.push(
    //       'You are using the "Custom field filter" with the field name "' +
    //         field_name +
    //         '" ' +
    //         count +
    //         " times. Please use this element only once to avoid errors.",
    //     );
    //   }
    // });

    // gather taxonomy filter errors
    // $.each(used_taxonomy_filters, function (taxonomy, count) {
    //   if (count > 1) {
    //     errors.push(
    //       'You are using the "Taxonomy filter" with the taxonomy "' +
    //         taxonomy +
    //         '" ' +
    //         count +
    //         " times. Please use this element only once to avoid errors.",
    //     );
    //   }
    // });

    if (!errors.length) {
      $(".wcpt-navigation-errors").hide();
    } else {
      $(".wcpt-navigation-errors").show();
      $(".wcpt-navigation-errors .wcpt-navigation-errors__warning").remove();
      var errors =
        '<li class="wcpt-navigation-errors__warning">' +
        errors.join('</li><li class="wcpt-navigation-errors__warning">') +
        "</li>";
      $(".wcpt-navigation-errors .wcpt-navigation-errors__warnings").html(
        errors,
      );
    }
  };

  dominator_ui.controllers.taxonomy_terms = function ($elm, data, e) {
    if (e) {
      // get
    } else {
      // set
      var $term = $('[wcpt-model-key="term"]'),
        $taxonomies = $('[wcpt-model-key="taxonomy"]');

      $taxonomies
        .off("change.wcpt_get_terms")
        .on("change.wcpt_get_terms", function () {
          var $this = $(this),
            taxonomy = $this.val(),
            $term = $this.siblings('[wcpt-model-key="term"]'),
            term = $term.data("wcpt-data"),
            $loading = $this.siblings(".wcpt-loading-term");

          if ($term.attr("data-wcpt-for-taxonomy") == taxonomy) {
            return;
          }

          $.ajax({
            type: "POST",
            url: ajaxurl,

            beforeSend: function () {
              $term.hide();
              $loading.show();
            },

            data: {
              action: "wcpt_get_attribute_terms",
              taxonomy: taxonomy,
            },

            success: function (data) {
              if (!data) {
                return;
              }

              $term.attr("data-wcpt-for-taxonomy", taxonomy);
              $term.html('<option value="">Select a term</option>');

              $.each(data, function (key, term) {
                $term.append(
                  '<option value="' +
                    term.slug +
                    '">' +
                    term.name +
                    "</option>",
                );
              });

              if (term) {
                $term.val(term);
              }

              $term.show();
              $loading.hide();
            },
          });
        });

      $term.each(function () {
        var $this = $(this),
          $taxonomy = $this.siblings('[wcpt-model-key="taxonomy"]'),
          term = $this.data("wcpt-data");

        if ($taxonomy.val()) {
          $taxonomy.change();
        }
      });
    }
  };

  dominator_ui.controllers.category = function ($elm, data, e) {
    var $hierarchy = $elm.closest(".wcpt-hierarchy");

    if (e) {
      // get

      var $target = $(e.target),
        checked = $target.prop("checked");

      // find and check any child terms
      if ($target.hasClass("wcpt-hr-parent-term")) {
        var ct_selector = "input[type=checkbox], input[type=radio]",
          $child_terms = $target
            .closest("label")
            .siblings(".wcpt-hr-child-terms-wrapper")
            .find(ct_selector);
        $child_terms.prop("checked", checked);
      }

      // find and uncheck any parent terms
      var $ancestors = $target.parents(".wcpt-hr-child-terms-wrapper");
      if ($ancestors.length) {
        $ancestors.each(function () {
          var $parent_term = $(this)
            .siblings("label")
            .find(".wcpt-hr-parent-term");
          $parent_term.prop("checked", false);
        });
      }

      var tt_id = [];
      $("input[type=checkbox], input[type=radio]", $hierarchy)
        .filter(":checked")
        .each(function () {
          tt_id.push($(this).val());
        });

      // upstream
      var $parent = $elm.data("wcpt-parent");
      $parent.data("wcpt-data")["category"] = tt_id;
      $parent.trigger("change");
    } else {
      // set

      // reveal selected sub cats
      // -- cache last child
      if (!$hierarchy.data("wcpt-last-child")) {
        var $last_child = $(
          "input[type=checkbox], input[type=radio]",
          $hierarchy,
        ).last();
        $hierarchy.data("wcpt-last-child", $last_child);
      }

      // if at last child reveal checked cats
      if ($hierarchy.data("wcpt-last-child")[0] === $elm[0]) {
        $hierarchy
          .find("input[type=checkbox], input[type=radio]")
          .filter(":checked")
          .each(function () {
            var $sc_wrap = $(this).parents(".wcpt-hr-child-terms-wrapper");
            $sc_wrap.parent().addClass("wcpt-show-sub-categories");
          });
      }
    }

    // break cat term cache on change
    // otherwise nav/col cat elm will keep
    // getting same labels from cache even
    // when user has changed query > cats
    if (
      typeof wcpt_terms_cache != "undefined" &&
      wcpt_terms_cache.product_cat
    ) {
      delete wcpt_terms_cache.product_cat;
    }
  };

  dominator_ui.controllers.columns = function ($elm, data, e) {
    // update column device tabs
    var $device_tabs = $elm.children(".wcpt-editor-tab-columns__device-tabs");
    $device_tabs.data("wcpt-columns", data);
    $device_tabs.trigger("update.wcpt");
  };

  dominator_ui.controllers.device_columns = function ($elm, data, e) {
    var device = $elm.attr("wcpt-model-key"),
      $columns = $elm.data("wcpt-children").filter(function () {
        return $("body").find($(this)).length; // only keep columns whose nodes exist in DOM
      }),
      $no_columns_message = $elm.find(".wcpt-no-device-columns-message");

    // 'no device columns' message
    $no_columns_message.toggleClass("wcpt-hide", !!data.length);
    $elm.toggleClass("wcpt-editor-columns-container--empty", !data.length);

    $columns.each(function () {
      var $column = $(this);

      // update column index
      var column_index = $column.attr("wcpt-model-key-index"),
        $column_name_input = $column.find(".wcpt-column-name-input"),
        column_number = parseInt(column_index, 10) + 1,
        column_placeholder = "Column #" + column_number;

      $column_name_input.attr("placeholder", column_placeholder);
    });
  };

  dominator_ui.controllers.column_settings = function ($elm, data, e) {
    if (!e) {
      // set

      // ensure ids
      if (!window.wcpt_timestamp) {
        window.wcpt_timestamp = Date.now();
      }

      if (!data.heading.id || !data.cell.id) {
        data.heading.id = window.wcpt_timestamp++;
        data.cell.id = window.wcpt_timestamp++;
      }

      // init tabs
      $(".wcpt-tabs", $elm).wcpt_tabs();

      // init block editors
      // -- heading
      $(".wcpt-column-heading-editor", $elm).wcpt_block_editor({
        add_element_partial: "add-column-heading-element",
        edit_row: false,
        add_row: false,
        connect_with: ".wcpt-column-heading-editor .wcpt-block-editor-row",
        data: data.heading.content,
      });

      // -- cell template
      $(".wcpt-column-template-editor", $elm).wcpt_block_editor({
        add_element_partial: "add-column-cell-element",
        edit_row: "cell-row",
        add_row: true,
        connect_with: ".wcpt-column-template-editor .wcpt-block-editor-row",
        data: data.cell.template,
      });
    } else {
      // get
    }

    // -- style notice
    var active_html_class = "wcpt-editor-active-option",
      $cell_style_tab_trigger = $elm.find(".wcpt-tab-trigger--cell-style"),
      $heading_style_tab_trigger = $elm.find(
        ".wcpt-tab-trigger--heading-style",
      ),
      $cell_style_tab_content = $elm.find(".wcpt-tab-content--cell-style"),
      $heading_style_tab_content = $elm.find(
        ".wcpt-tab-content--heading-style",
      ),
      $heading_sorting_tab_trigger = $elm.find(
        ".wcpt-tab-trigger--heading-sorting",
      ),
      $heading_tooltip_tab_trigger = $elm.find(
        ".wcpt-tab-trigger--heading-tooltip",
      ),
      $heading_sorting_tab_content = $elm.find(
        ".wcpt-tab-content--heading-sorting",
      ),
      $heading_tooltip_tab_content = $elm.find(
        ".wcpt-tab-content--heading-tooltip",
      );

    // apply active class on input options
    $cell_style_tab_content.add($heading_style_tab_content).each(function () {
      var $this = $(this),
        $style = $this.find('[wcpt-model-key="style"]').first(),
        style = $style.data("wcptData");

      // reset active class
      $this.find("." + active_html_class).removeClass(active_html_class);

      // go over style data and apply active class to matching options
      if (style) {
        $.each(style, (selector, props) => {
          $.each(props, (prop, value) => {
            if (value) {
              var $target = $this
                .find(`[wcpt-model-key="${selector}"]`)
                .find(`[wcpt-model-key="${prop}"]`);

              if ($target.is(":radio")) {
                $target.each(function () {
                  if ($(this).val() === selector_props.value) {
                    $(this).addClass(active_html_class);
                  }
                });
              } else {
                $target.addClass(active_html_class);
              }
            }
          });
        });
      }
    });

    // add the active option count
    $cell_style_tab_trigger.add($heading_style_tab_trigger).each(function () {
      var $this = $(this),
        $tab_content = $this.hasClass("wcpt-tab-trigger--cell-style")
          ? $cell_style_tab_content
          : $heading_style_tab_content,
        active_prop_count = $tab_content.find("." + active_html_class).length;

      // add the count
      $this.find(".wcpt-editor-active-props-count").remove();
      if (active_prop_count) {
        var title =
          active_prop_count === 1
            ? "There is 1 active option"
            : `There are ${active_prop_count} active options`;
        $this.append(
          `<span class="wcpt-editor-active-props-count" title="${title}"></span>`,
        );
      }
    });

    // blue indicator on Sorting / Tooltip tabs when enabled
    function set_heading_feature_tab_indicator(
      $trigger,
      enabled,
      feature_label,
    ) {
      $trigger.find(".wcpt-editor-active-props-count").remove();
      if (enabled) {
        $trigger.append(
          `<span class="wcpt-editor-active-props-count" title="${feature_label} is enabled for this column"></span>`,
        );
      }
    }

    set_heading_feature_tab_indicator(
      $heading_sorting_tab_trigger,
      !!(data.heading && data.heading.sorting && data.heading.sorting.enabled),
      "Sorting",
    );
    set_heading_feature_tab_indicator(
      $heading_tooltip_tab_trigger,
      !!(data.heading && data.heading.tooltip && data.heading.tooltip.enabled),
      "Tooltip",
    );

    // mark used style props inside Sorting / Tooltip style toggles
    dominator_ui.controllers.mark_used_style_and_condition_props(
      $heading_sorting_tab_content.add($heading_tooltip_tab_content),
      data,
      e,
    );
  };

  dominator_ui.controllers.attribute_option = function ($elm, data, e) {
    if (!e) {
      // set
      $(".wcpt-select-icon").select2({
        templateResult: wcptRenderIconTemplate,
        templateSelection: wcptRenderIconTemplate,
        dropdownParent: $(".wcpt-block-editor-lightbox-content:visible"),
      });
    } else {
      // get
    }
  };

  dominator_ui.controllers.mark_used_style_and_condition_props_old = function (
    $elm,
    data,
    e,
  ) {
    // mark active style prop options
    var active_html_class = "wcpt-editor-active-option";

    // style
    // -- reset previous feedback
    // -- -- html class on input option container
    $elm.find(`.${active_html_class}`).removeClass(`${active_html_class}`);
    // -- -- active prop count
    $elm.find(".wcpt-editor-active-props-count").remove();

    if (data.style) {
      var used_style_props = [];

      for (const [selector, props] of Object.entries(data.style)) {
        for (const [prop, value] of Object.entries(props)) {
          if (value) {
            used_style_props.push({
              selector: selector,
              prop: prop,
              value: value, // Store the value for radio button matching
            });
          }
        }
      }

      // -- highlight active props
      used_style_props.forEach((selector_props) => {
        var $target = $elm
          .find(`[wcpt-model-key="${selector_props.selector}"]`)
          .find(`[wcpt-model-key="${selector_props.prop}"]`);

        if ($target.is(":radio")) {
          // For radio buttons, find the wrapper of the radio with matching value
          $target.each(function () {
            if ($(this).val() === selector_props.value) {
              $(this).addClass(active_html_class);
            }
          });
        } else {
          $target.addClass(active_html_class);
        }
      });

      // -- show selector > active prop count
      $elm
        .find('[wcpt-model-key="style"] .wcpt-toggle-label')
        .each(function () {
          var $toggle_label = $(this),
            $toggle_content = $toggle_label.closest(".wcpt-toggle-options"),
            active_prop_count = $toggle_content.find(
              `.${active_html_class}`,
            ).length;
          if (active_prop_count) {
            $toggle_label.append(
              `<span class="wcpt-editor-active-props-count" title="Number of active options">${active_prop_count} option${
                active_prop_count > 1 ? "s" : ""
              } used</span>`,
            );
          }
        });
    }

    // condition
    // -- mark active condition prop options
    if (data.condition) {
      var active_condition_props = [];
      conditions = [
        "custom_field_enabled",
        "attribute_enabled",
        "category_enabled",
        "price_enabled",
        "stock_enabled",
        "product_type_enabled",
        "store_timings_enabled",
        "user_role_enabled",
      ];

      conditions.forEach((i) => {
        if (data.condition[i]) {
          active_condition_props.push(i);
        }
      });

      // -- highlight active props
      active_condition_props.forEach((condition_prop) => {
        $elm
          .find(
            `[wcpt-model-key="condition"] [wcpt-model-key="${condition_prop}"]`,
          )
          .addClass(active_html_class);
      });

      // -- show selector > active prop count
      $elm
        .find('[wcpt-model-key="condition"] > .wcpt-toggle-label')
        .each(function () {
          var $this__toggle_label = $(this);
          if (active_condition_props.length) {
            $this__toggle_label.append(
              `<span class="wcpt-editor-active-props-count" title="Number of active options">${
                active_condition_props.length
              } option${
                active_condition_props.length > 1 ? "s" : ""
              } used</span>`,
            );
          }
        });
    }
  };

  dominator_ui.controllers.mark_used_style_and_condition_props = function (
    $elm,
    data,
    e,
  ) {
    const $toggle_container = $(".wcpt-toggle-options", $elm);

    $toggle_container.each(function () {
      const $this = $(this);
      const $label = $(">.wcpt-toggle-label", $this);
      let total_used = 0;

      // Remove old count display, if exists, to avoid duplicates
      $label.find(".wcpt-editor-active-props-count").remove();

      $("input, select, textarea", $this).each(function () {
        const $this_input = $(this);
        // For checkboxes/radios, count if checked; for others, count if val() is non-empty
        if (
          ($this_input.is(":checkbox") || $this_input.is(":radio")
            ? $this_input.is(":checked")
            : $this_input.val() !== "" && $this_input.val() !== null) &&
          $this_input.val() !== $this_input.attr("wcpt-default-value") &&
          !$this_input.attr("data-wcpt-exclude-from-count") &&
          !$this_input.closest("[wcpt-disabled]").length &&
          $this_input.attr("wcpt-model-key")
        ) {
          total_used++;
          $this_input.addClass("wcpt-editor-active-option");
        } else {
          $this_input.removeClass("wcpt-editor-active-option");
        }
      });

      if (total_used) {
        $label.append(
          `<span class="wcpt-editor-active-props-count" title="Number of active options">${total_used} option${
            total_used > 1 ? "s" : ""
          } used</span>`,
        );
      }
    });
  };

  function wcpt_discount_heading_fields($scope) {
    var $fields = $scope.find(".wcpt-discount-heading-fields");
    if (!$fields.length) {
      return;
    }

    var headings = $scope
      .find('[wcpt-model-key="show_headings"]')
      .prop("checked");
    $fields.toggle(!!headings);
    $fields.children("[data-wcpt-discount-column]").each(function () {
      var column = $(this).attr("data-wcpt-discount-column");
      var enabled = $scope
        .find('[wcpt-model-key="show_' + column + '"]')
        .prop("checked");
      $(this).toggle(!!enabled);
    });
  }

  $("body").on(
    "change",
    '.wcpt-discount-table-settings [wcpt-model-key="show_headings"], .wcpt-discount-table-settings [wcpt-model-key="show_quantity"], .wcpt-discount-table-settings [wcpt-model-key="show_price"], .wcpt-discount-table-settings [wcpt-model-key="show_discount"]',
    function () {
      wcpt_discount_heading_fields(
        $(this).closest(".wcpt-discount-table-settings"),
      );
    },
  );

  dominator_ui.controllers["edit-element-lightbox"] = function ($elm, data, e) {
    if ($elm.attr("data-wcpt-grid-combobox") === "1") {
      $elm.addClass("wcpt-grid-combobox-lock");
    }

    dominator_ui.controllers.mark_used_style_and_condition_props($elm, data, e);

    if (data.type === "multi_property_grid") {
      dominator_ui.controllers.property_list_options($elm, data, e);
    }

    if (!e && data.type === "discount_table") {
      var discount_table_defaults = {
        borders: "none",
        show_quantity: true,
        show_price: true,
        show_discount: false,
        show_headings: false,
        heading_quantity: "",
        heading_price: "",
        heading_discount: "",
      };
      $.each(discount_table_defaults, function (key, value) {
        if (typeof data[key] !== "undefined" && data[key] !== "") {
          return;
        }
        data[key] = value;
        var $input = $elm.find('[wcpt-model-key="' + key + '"]');
        if ($input.is(":checkbox")) {
          $input.prop("checked", !!value);
        } else if ($input.is(":radio")) {
          $input.filter('[value="' + value + '"]').prop("checked", true);
        }
      });
    }

    if (data.type === "discount_table") {
      wcpt_discount_heading_fields($elm);
    }

    if (!e && data.type === "login_to_see") {
      var login_to_see_seed = dominator_ui.initial_data.element_login_to_see;
      ["logged_out", "logged_in"].forEach(function (slot_key) {
        var slot = data[slot_key];
        var has_elements = false;
        if (Array.isArray(slot)) {
          for (var slot_index = 0; slot_index < slot.length; slot_index++) {
            if (
              slot[slot_index] &&
              slot[slot_index].elements &&
              slot[slot_index].elements.length
            ) {
              has_elements = true;
              break;
            }
          }
        }
        if (
          has_elements ||
          !login_to_see_seed ||
          !login_to_see_seed[slot_key]
        ) {
          return;
        }
        data[slot_key] = $.extend(true, [], login_to_see_seed[slot_key]);
        dominator_ui.ensure_nested_ids(data[slot_key]);
        var $slot_editor = $elm.find('[wcpt-model-key="' + slot_key + '"]');
        var slot_block_editor = $slot_editor.data("wcpt_block_editor");
        if (slot_block_editor) {
          slot_block_editor.model.set_data(data[slot_key], false);
        }
      });
    }

    if (!e) {
      // set
      $(".wcpt-select-icon").select2({
        templateResult: wcptRenderIconTemplate,
        templateSelection: wcptRenderIconTemplate,
        dropdownParent: $(".wcpt-block-editor-lightbox-content", $elm),
      });

      // media image
      if (
        typeof data.media_id !== "undefined" &&
        typeof data.url !== "undefined"
      ) {
        var $url = $elm.data("wcpt-children").filter('[wcpt-model-key="url"]'),
          $img = data.url ? $('<img src="' + data.url + '">') : "",
          $button = $url.siblings(".wcpt-select-media-button"),
          mediaUploader = null;
        $url.siblings(".wcpt-selected-media-display").html($img);

        $button.on("click", function (e) {
          e.preventDefault();
          var $this = $(this);

          // If the uploader object has already been created, reopen the dialog
          if (mediaUploader) {
            mediaUploader.open();
            return;
          }

          // Extend the wp.media object
          mediaUploader = wp.media.frames.file_frame = wp.media({
            title: "Choose Image",
            button: {
              text: "Choose Image",
            },
            multiple: false,
          });

          // When a file is selected, grab the URL and set it as the text field's value
          mediaUploader.on("select", function () {
            attachment = mediaUploader
              .state()
              .get("selection")
              .first()
              .toJSON();
            $this
              .siblings('[wcpt-model-key="media_id"]')
              .val(attachment.id)
              .change();
            $this
              .siblings('[wcpt-model-key="url"]')
              .val(attachment.url)
              .change();
            $this
              .siblings(".wcpt-selected-media-display")
              .html('<img style="" src="' + attachment.url + '"/>');
          });

          // Open the uploader dialog
          mediaUploader.open();
        });
      }

      // relabel rules
      if (
        (data.attribute_name &&
          data.attribute_name !== "_custom" &&
          (typeof data.relabels === "undefined" ||
            typeof window.wcpt_terms_cache === "undefined" ||
            typeof window.wcpt_terms_cache[data.attribute_name] ===
              "undefined")) ||
        data.taxonomy
      ) {
        // show 'loading...'
        $elm.find('[data-loading="terms"]').show();
        $elm.find('[wcpt-model-key="relabels"]').hide();

        var taxonomy = data.taxonomy
            ? data.taxonomy
            : "pa_" + data.attribute_name,
          limit_terms;
        if (taxonomy == "product_cat") {
          limit_terms = $.extend([], wcpt.data.query.category);
        }

        verify_terms(data.relabels, taxonomy, limit_terms).then(
          function (modified_terms) {
            if (modified_terms) {
              // update data
              data.relabels = $.extend(true, [], modified_terms);

              // limit number of terms length
              data.relabels.length = Math.min(data.relabels.length, 50);

              // downstream
              var $relabels = $('[wcpt-model-key="relabels"]', $elm);
              if (
                $elm.is(
                  '[data-partial="attribute_filter"], [data-partial="category_filter"], [data-partial="taxonomy_filter"]',
                )
              ) {
                $relabels.html(
                  dominator_ui.row_templates.relabel_rule_term_filter_element_2,
                ); // row template
              } else {
                $relabels.html(
                  dominator_ui.row_templates.relabel_rule_term_column_element_2,
                ); // row template
              }
              dominator_ui.init($relabels, data.relabels);

              // upstream
              $elm.change();
            }

            // hide 'loading...'
            $elm.find('[data-loading="terms"]').hide();
            $elm.find('[wcpt-model-key="relabels"]').show();
          },
        );
      }
    } else {
      // get

      // attribute changed
      if (
        $(e.target).is(
          'select[wcpt-model-key="attribute_name"], select[wcpt-model-key="taxonomy"]',
        )
      ) {
        // custom attribute - no relabels.. bail
        if (data.attribute_name && data.attribute_name === "_custom") {
          return;
        }

        // select_variation.. bail
        if (
          $(e.target).closest('[wcpt-row-template="identify_variation"]').length
        ) {
          return;
        }

        // show 'loading...'
        $elm.find('[data-loading="terms"]').show();
        $elm.find('[wcpt-model-key="relabels"]').hide();

        var taxonomy = data.taxonomy
          ? data.taxonomy
          : "pa_" + data.attribute_name;

        get_terms(taxonomy).then(function (terms) {
          // async

          // limit length
          terms.length = Math.min(terms.length, 50);

          // update data
          data.relabels = $.extend(true, [], terms);

          // downstream
          var $relabels = $('[wcpt-model-key="relabels"]', $elm);
          if (
            $elm.is(
              '[data-partial="attribute_filter"], [data-partial="category_filter"], [data-partial="taxonomy_filter"]',
            )
          ) {
            $relabels.html(
              dominator_ui.row_templates.relabel_rule_term_filter_element_2,
            ); // row template
          } else {
            $relabels.html(
              dominator_ui.row_templates.relabel_rule_term_column_element_2,
            ); // row template
          }
          dominator_ui.init($relabels, data.relabels);

          // upstream
          $elm.change();

          // hide 'loading...'
          $elm.find('[data-loading="terms"]').hide();
          $elm.find('[wcpt-model-key="relabels"]').show();
        });
      }
    }

    // always

    // custom field range & price - auto 'single:true'
    if (
      data.type == "price_filter" ||
      data.type == "rating_filter" ||
      data.type == "range_filter" ||
      (data.type == "custom_field_filter" && data.compare == "BETWEEN")
    ) {
      if (!data.single) {
        $elm.find('[wcpt-model-key="single"]').prop("checked", true);
        data.single = true;
        $elm.change(); // refresh required to trigger prop conditions
      }
    }
  };

  dominator_ui.controllers.property_list_options = function ($elm, data, e) {
    // Validate required keys
    if (!data || !data.layout) return;

    // Map of prop config; expand as settings evolve
    var map = {
      "{layout}_full_width": {
        condition: "hide",
        properties: ["width"],
      },
      "{layout}_border_and_padding": {
        skip_layout: ["table"],
        condition: "show",
        properties: [
          "--wcpt-property-list-{layout}-border-width",
          "--wcpt-property-list-{layout}-border-color",
          "--wcpt-property-list-{layout}-border-style",
          "--wcpt-property-list-{layout}-border-radius",
          "--wcpt-property-list-{layout}-padding-top",
          "--wcpt-property-list-{layout}-padding-right",
          "--wcpt-property-list-{layout}-padding-bottom",
          "--wcpt-property-list-{layout}-padding-left",
        ],
      },
      column_separator: {
        condition: "show",
        properties: [
          "--wcpt-property-list-{layout}-separator-width",
          "--wcpt-property-list-{layout}-separator-height",
          "--wcpt-property-list-{layout}-separator-color",
        ],
      },
      column_row_separator: {
        condition: "show",
        properties: [
          "--wcpt-property-list-column-row-separator-width",
          "--wcpt-property-list-column-row-separator-height",
          "--wcpt-property-list-column-row-separator-color",
        ],
      },
    };

    // hide show more/less gap if row
    if (data.layout === "row") {
      $elm
        .find('[wcpt-model-key="--wcpt-property-list-toggle-button-gap-above"]')
        .closest(".wcpt-editor-row-option")
        .hide();
    } else {
      $elm
        .find('[wcpt-model-key="--wcpt-property-list-toggle-button-gap-above"]')
        .closest(".wcpt-editor-row-option")
        .show();
    }

    // Correct selector for layout style container
    var $style_container = $elm.find(
      '[wcpt-model-key="style"] [wcpt-model-key="[id].wcpt-property-list--' +
        data.layout +
        '-layout"]',
    );

    $.each(map, function (key, config) {
      if (config.skip_layout && config.skip_layout.includes(data.layout))
        return;

      var actualKey = key.replace("{layout}", data.layout);
      $.each(config.properties, function (_, prop) {
        var actualProp = prop.replace("{layout}", data.layout);
        var $propInput = $style_container
          .find('[wcpt-model-key="' + actualProp + '"]')
          .closest(".wcpt-editor-row-option");

        // Defensive: skip if not found
        if (!$propInput.length) return;

        // Conditionally hide/show
        if (config.condition === "show") {
          if (data[actualKey]) {
            $propInput.show();
          } else {
            $propInput.hide();
          }
        } else if (config.condition === "hide") {
          if (data[actualKey]) {
            $propInput.hide();
          } else {
            $propInput.show();
          }
        }
      });
    });
  };

  dominator_ui.controllers.relabels = function ($elm, data, e) {
    if (!e) {
      // set
      var $tabs = $(".wcpt-tabs", $elm).wcpt_tabs(),
        tabs = $tabs.data("wcpt_tabs");

      // enable clear label tab if clear label field has been set previously
      if (data.clear_label) {
        tabs.ctrl.enable_tab_index(1);
      }

      // remove clear label field if clear label tab is disabled
      $tabs.on("tab_disabled", function (e, index) {
        if (index == 1) {
          $elm.find('input[wcpt-model-key="clear_label"]').val("").change();
        }
      });
    } else {
      // get
    }
  };

  dominator_ui.controllers.rating_options = function ($elm, data, e) {
    if (!e) {
      // set
      var $tabs = $(".wcpt-tabs", $elm).wcpt_tabs(),
        tabs = $tabs.data("wcpt_tabs");

      // enable clear label tab if clear label field has been set previously
      if (data.clear_label) {
        tabs.ctrl.enable_tab_index(1);
      }

      // remove clear label field if clear label tab is disabled
      $tabs.on("tab_disabled", function (e, index) {
        if (index == 1) {
          $elm.find('input[wcpt-model-key="clear_label"]').val("").change();
        }
      });
    } else {
      // get
    }
  };

  dominator_ui.controllers.range_options = function ($elm, data, e) {
    if (!e) {
      // set
      var $tabs = $(".wcpt-tabs", $elm).wcpt_tabs(),
        tabs = $tabs.data("wcpt_tabs");

      // enable clear label tab if clear label field has been set previously
      if (data.clear_label) {
        tabs.ctrl.enable_tab_index(1);
      }

      // remove clear label field if clear label tab is disabled
      $tabs.on("tab_disabled", function (e, index) {
        if (index == 1) {
          $elm.find('input[wcpt-model-key="clear_label"]').val("").change();
        }
      });
    } else {
      // get
    }
  };

  dominator_ui.controllers.manual_options = function ($elm, data, e) {
    if (!e) {
      // set
      $(".wcpt-tabs", $elm).wcpt_tabs();
    } else {
      // get
    }
  };

  // property list row
  dominator_ui.controllers.property_list_row = function ($elm, data, e) {
    if (!e) {
      // set
      var $tabs = $(".wcpt-tabs", $elm).wcpt_tabs(),
        tabs = $tabs.data("wcpt_tabs");
    } else {
      // get
    }
  };

  // archive override row
  dominator_ui.controllers.archive_override_row = function ($elm, data, e) {
    if (!e) {
      // set
      $("select[multiple]", $elm).select2({
        multiple: true,
        closeOnSelect: false,
        width: "100%",
      });
    } else {
      // get
    }
  };

  // download csv column heading
  dominator_ui.controllers.download_csv_column = function ($elm, data, e) {
    if (!e) {
      // set
    } else {
      // get
      if (!data.column_heading) {
        $('input[wcpt-model-key="column_heading"]', $elm).css({
          "border-color": "#e53935",
          background: "rgb(244 67 54 / 5%)",
        });
      } else {
        $('input[wcpt-model-key="column_heading"]', $elm).css({
          "border-color": "",
          background: "",
        });
      }
    }
  };

  // checkbox selection
  dominator_ui.controllers.checkbox_selection = function ($elm, data, e) {
    $checkbox_wrapper = $elm.closest(".wcpt-editor-checkbox-label");
    if ($elm.is(":checked")) {
      $checkbox_wrapper.addClass("wcpt-editor-checkbox-label--checked");
    } else {
      $checkbox_wrapper.removeClass("wcpt-editor-checkbox-label--checked");
    }
  };

  // pro license v2
  dominator_ui.controllers.pro_license_v2 = function ($elm, data, e) {
    if (!e) {
      // set
      window.wcpt_pro_license_v2_initial_json = JSON.stringify(data);
    } else {
      // get
      clearTimeout(window.wcpt_pro_license_v2_debounceTimer);
      window.wcpt_pro_license_v2_debounceTimer = setTimeout(() => {
        if (window.wcpt_pro_license_v2_initial_json !== JSON.stringify(data)) {
          window.wcpt_pro_license_v2_initial_json = JSON.stringify(data);

          // Perform AJAX call to backend to update license key details
          $.ajax({
            url: ajaxurl,
            type: "POST",
            data: {
              action: "wcpt_update_license_key_details_from_frontend",
              wcpt_nonce: $elm.attr("data-wcpt-nonce") || "",
              license_data: window.wcpt_pro_license_v2_initial_json,
            },
          });
        }
      }, 2000);
    }
  };
  /* initial data */

  // block editor — edit cell row (cell-row.php)
  dominator_ui.initial_data.cell_row = {
    column_count: 1,
    style: {},
    condition: {},
  };

  // sku
  dominator_ui.initial_data.element_sku = {
    variable_switch: true,
    property_label_icon_source: "included",
    click_action: "",
    style: {},
    condition: {},
  };

  // custom field filter
  dominator_ui.initial_data.element_custom_field_filter = {
    accordion_always_open: true,
    heading: false,
    display_type: "dropdown",
    manager: "",
    acf_field_type: "basic",
    manual_options: [],
    range_options: [],
    compare: "IN",
    show_all_label: "Show all",
    field_type: "NUMERIC",
    field_type__exact_match: "CHAR",
    order__exact_match: "ASC",
    non_numeric_value_treatement: "convert",
    ignore_values: "n.a.| n/a | - | _ | * ",
    empty_value_treatement: "exclude",
    heading_format__op_selected: "only_heading",
    search_enabled: false,
    search_placeholder: "Search",
  };

  //-- manual option
  dominator_ui.initial_data.custom_field_filter_manual_option = {
    label: "[custom_field_value]",
  };

  //-- range option
  dominator_ui.initial_data.custom_field_filter_range_option = {
    label: "[custom_field_value]",
  };

  // date picker filter
  dominator_ui.initial_data.element_date_picker_filter = {
    accordion_always_open: true,
    date_source: "publish_date",
    custom_field_type: "numeric",
    acf_field_type: "date_picker",
    heading: "Date picker",
    display_type: "dropdown",
    heading_format__op_selected: "only_heading",
    filter_option_labels: {
      start_date: "Events from date:",
      end_date: "Events until date:",
      apply: "Apply",
      reset: "Reset",
    },
    clear_filter_labels: {
      start_date: "From date: {date}",
      end_date: "Until date: {date}",
      date_format: "j M, Y",
    },
    style: {},
  };

  // date
  dominator_ui.initial_data.element_date = {
    format: "j M, Y",
    date_source: "publish_date",
    custom_field_type: "numeric",
    acf_field_type: "date_picker",
    condition: {},
    style: {},
  };

  // attribute filter
  dominator_ui.initial_data.element_attribute_filter = {
    accordion_always_open: true,
    display_type: "dropdown",
    relabels: [],
    heading: [
      {
        style: {},
        elements: [{ type: "text", style: {}, text: "[attribute] " }],
        type: "row",
      },
    ],
    show_all_label: "Show all",
    click_action: false,
    heading_format__op_selected: "only_heading",
    search_enabled: false,
    search_placeholder: "Search [attribute]",
  };

  //-- relabel
  dominator_ui.initial_data.attribute_filter_relabel_rule = {
    label: "[term_name]",
  };

  // taxonomy filter
  dominator_ui.initial_data.element_taxonomy_filter = {
    accordion_always_open: true,
    display_type: "dropdown",
    relabels: [],
    heading: [
      {
        style: {},
        elements: [{ type: "text", style: {}, text: "[taxonomy] " }],
        type: "row",
      },
    ],
    heading_format__op_selected: "only_heading",
    show_all_label: "Show all",
    pre_open_depth: 1,
    click_action: false,
    search_enabled: false,
    search_placeholder: "Search [taxonomy]",
  };

  // brand filter
  dominator_ui.initial_data.element_brand_filter = {
    accordion_always_open: true,
    display_type: "dropdown",
    relabels: [],
    heading: [
      {
        style: {},
        elements: [{ type: "text", style: {}, text: "Brand" }],
        type: "row",
      },
    ],
    heading_format__op_selected: "only_heading",
    show_all_label: "Show all",
    pre_open_depth: 1,
    click_action: false,
    search_enabled: false,
    search_placeholder: "Search brand",
  };

  //-- relabel
  dominator_ui.initial_data.taxonomy_filter_relabel_rule = {
    label: "[term_name]",
  };

  // tags filter
  dominator_ui.initial_data.element_tags_filter = {
    accordion_always_open: true,
    display_type: "dropdown",
    relabels: [],
    taxonomy: "product_tag",
    heading: [
      {
        style: {},
        elements: [{ type: "text", style: {}, text: "Product tags " }],
        type: "row",
      },
    ],
    heading_format__op_selected: "only_heading",
    show_all_label: "Show all",
    pre_open_depth: 1,
    click_action: false,
    search_enabled: false,
    search_placeholder: "Search Tags",
  };

  // //-- relabel
  // dominator_ui.initial_data.tags_filter_relabel_rule = {
  // 	label: '[term_name]',
  // };

  // search
  dominator_ui.initial_data.element_search = {
    heading: "",
    placeholder: "Search",
    keyword_match_type: "all",
    clear_label: 'Search: "[kw]"',
    target: ["title", "content"],
    custom_fields: [],
    attributes: [],
    keyword_separator: " ",
    reset_others: true,
  };

  // Responsive nav: relocates laptop Search elements outside the filter modal
  dominator_ui.initial_data.element_search__responsive = {
    heading_mode: "keep",
    heading: "",
    placeholder_mode: "keep",
    placeholder: "",
  };

  // discount table
  dominator_ui.initial_data.element_discount_table = {
    borders: "none",
    show_quantity: true,
    show_price: true,
    show_discount: false,
    show_headings: false,
    heading_quantity: "",
    heading_price: "",
    heading_discount: "",
    style: {},
    condition: {},
  };

  // checkbox
  dominator_ui.initial_data.element_checkbox = {
    heading_enabled: false,
    style: {},
    condition: {},
  };

  // add selected to cart
  dominator_ui.initial_data.element_add_selected_to_cart = {
    add_selected_label: "Add selected ({total_qty}) for {total_cost}",
    add_selected_label__single_item: "",
    add_selected__unselected_label: "Add selected to cart",
    select_all_label: "Select all",
    clear_all_label: "Clear all",

    select_all_enabled: true,
    clear_all_enabled: true,
    duplicate_enabled: true,

    style: {
      "[id].wcpt-add-selected--unselected > .wcpt-add-selected__add": {
        opacity: 0.5,
      },
    },
  };

  // login to see
  dominator_ui.initial_data.element_login_to_see = {
    link_guest_message: true,
    logged_out: [
      {
        style: {},
        condition: {},
        type: "row",
        elements: [
          {
            type: "icon",
            name: "lock",
            icon_source: "included",
            style: {},
          },
          { type: "text", text: "Login", style: {} },
        ],
      },
    ],
    logged_in: [
      {
        style: {},
        condition: {},
        type: "row",
        elements: [
          {
            type: "price",
            style: {},
            condition: {},
            template: [
              {
                style: {},
                elements: [
                  {
                    type: "regular_price",
                    style: { ".wcpt-product-on-sale [id]": {} },
                  },
                ],
              },
            ],
            sale_template: [
              {
                style: {},
                elements: [
                  {
                    type: "sale_price",
                    style: { ".wcpt-product-on-sale [id]": {} },
                  },
                  {
                    type: "regular_price",
                    style: { ".wcpt-product-on-sale [id]": {} },
                  },
                ],
              },
            ],
            variable_template: [
              {
                style: [],
                elements: [
                  { type: "lowest_price", style: { "[id]": {} } },
                  {
                    type: "text",
                    style: { "[id]": { "margin-right": "6px" } },
                    text: "-",
                  },
                  { type: "highest_price", style: { "[id]": {} } },
                ],
              },
            ],
          },
        ],
      },
    ],
    style: {},
    condition: {},
  };

  // tooltip
  dominator_ui.initial_data.element_tooltip =
    dominator_ui.initial_data.element_tooltip__nav = {
      label: [
        {
          style: {},
          condition: {},
          elements: [{ type: "icon", style: {}, name: "help-circle" }],
          type: "row",
        },
      ],
      content: "This content will appear when the tooltip label is hovered.",
      hover_permitted: true,
      trigger: "hover",
      style: {},
      condition: {},
    };

  // result count filter
  dominator_ui.initial_data.element_result_count = {
    message:
      "Showing [first_result] – [last_result] of [total_results] results",
    single_page_message: "Showing all [total_results] results",
    single_result_message: "Showing the single result",
    no_results_message: "",
    style: {},
  };

  // availability filter
  dominator_ui.initial_data.element_availability_filter = {
    accordion_always_open: true,
    display_type: "dropdown",
    heading: "Availability",
    options_mode: "all_three",
    hide_label: "Hide out of stock",
    clear_filter_label: "Available",
    available_label: "Available",
    out_of_stock_label: "Out of stock",
    all_label: "Show all",
    clear_filter_label_available: "Available",
    clear_filter_label_out_of_stock: "Out of stock",
  };

  // on sale filter
  dominator_ui.initial_data.element_on_sale_filter = {
    accordion_always_open: true,
    display_type: "dropdown",
    heading: "On Sale",
    on_sale_label: "Only on sale items",
  };

  // category filter
  dominator_ui.initial_data.element_category_filter = {
    accordion_always_open: true,
    display_type: "dropdown",
    heading: "Category",
    heading_format__op_selected: "only_heading",
    relabels: [],
    show_all_label: "Show all",
    taxonomy: "product_cat",
    hide_empty: false,
    pre_open_depth: 0,
    click_action: false,
    search_enabled: false,
    search_placeholder: "Search Category",
  };

  // csv download
  dominator_ui.initial_data.element_download_csv = {
    label: "Download CSV",
    plain_text_header: false,
    columns: [
      {
        column_heading: "Name",
        property: "title",
      },

      {
        column_heading: "SKU",
        property: "sku",
      },

      {
        column_heading: "Regular price",
        property: "regular_price",
      },

      {
        column_heading: "Sale price",
        property: "sale_price",
      },
    ],
  };

  // sort by
  dominator_ui.initial_data.element_sort_by = {
    accordion_always_open: true,
    heading: "Sort by",
    default_option_label: "Sort by default",
    enable_icon: true,
    dropdown_options: [
      // title - ASC
      {
        orderby: "title",
        order: "ASC",
        meta_key: "",
        label: "Sort by Name A - Z",
      },

      // title - DESC
      {
        orderby: "title",
        order: "DESC",
        meta_key: "",
        label: "Sort by Name Z - A",
      },

      // price - ASC
      {
        orderby: "price",
        order: "ASC",
        meta_key: "",
        label: "Sort by Price low to high",
      },

      // price - DESC
      {
        orderby: "price-desc",
        order: "DESC",
        meta_key: "",
        label: "Sort by Price high to low",
      },

      // date
      {
        orderby: "date",
        order: "DESC",
        meta_key: "",
        label: "Sort by Newness",
      },
    ],
  };

  // sort by - option
  dominator_ui.initial_data.attribute_option = {
    attribute_name: "",
    style: {
      color: "",
      background: "",
    },
    enable_property_label: true,
    property_label_text: "[attribute_name]",
    property_label_icon_source: "included",
  };

  // results per page
  dominator_ui.initial_data.element_results_per_page = {
    accordion_always_open: true,
    plain_text_header: false,
    heading: "[limit] per page",
    dropdown_options: [
      {
        label: "10 per page",
        results: 10,
      },
      {
        label: "20 per page",
        results: 20,
      },
      {
        label: "30 per page",
        results: 30,
      },
    ],
  };

  // results per page - option
  dominator_ui.initial_data.results_per_page_option = {
    results: 10,
    label: "10 per page",
  };

  // category
  dominator_ui.initial_data.element_category = {
    separator: " ⋅ ",
    display_as_chips: false,
    empty_relabel: false,
    property_label_icon_source: "included",
    relabels: [],
    click_action: "",
    taxonomy: "product_cat",
    style: {},
    condition: {},
  };

  //-- relabel
  dominator_ui.initial_data.relabels = [];

  // taxonomy
  dominator_ui.initial_data.element_taxonomy = {
    separator: " ⋅ ",
    empty_relabel: false,
    property_label_icon_source: "included",
    click_action: "",
    relabels: [],
    style: {},
    condition: {},
  };

  // brand
  dominator_ui.initial_data.element_brand = {
    separator: " ⋅ ",
    empty_relabel: false,
    property_label_icon_source: "included",
    exclude_terms: [],
    click_action: "",
    style: {},
    condition: {},
  };

  // tags
  dominator_ui.initial_data.element_tags = {
    separator: " ⋅ ",
    display_as_chips: false,
    empty_relabel: false,
    property_label_icon_source: "included",
    relabels: [],
    taxonomy: "product_tag",
    click_action: "",
    style: {},
    condition: {},
  };

  // custom_field
  dominator_ui.initial_data.element_custom_field = {
    default_relabel: "[custom_field_value]",
    empty_relabel: "",
    property_label_icon_source: "included",
    relabel_rules: [],
    manager: "",
    media_img_size: "thumbnail",
    img_val_type: "url",
    display_as: "text",
    pdf_link_label: "Download",
    pdf_val_type: "url",
    style: {},
    condition: {},
  };

  //-- relabel
  dominator_ui.initial_data.custom_field_relabel_rule = {
    label: "[custom_field_value]",
    compare: "=",
  };

  // audio player
  dominator_ui.initial_data.element_audio_player = {
    source: "content",
    custom_field_name: "",
    player_type: "wordpress_audio_player",
    loop: true,
    html_class: "",
    second_click_action: "stop",
    playing_icon: "music",
    condition: {},
    style: {},
  };

  // dot
  dominator_ui.initial_data.element_dot = {
    hide_last: false,
    hide_first: false,
    style: {},
  };

  // dot__col
  dominator_ui.initial_data.element_dot__col = {
    hide_last: false,
    hide_first: false,
    style: {},
    condition: {},
  };

  // space
  dominator_ui.initial_data.element_space = {
    width: "",
    style: {},
  };

  // space__col
  dominator_ui.initial_data.element_space__col = {
    width: "",
    style: {},
    condition: {},
  };

  // title
  dominator_ui.initial_data.element_title = {
    link: "product_page",
    custom_field: "",
    custom_field_default_product_page: true,
    line_clamp: "",
    style: {},
    condition: {},
  };

  // content
  dominator_ui.initial_data.element_content = {
    limit_by: "",
    limit: "",
    line_clamp: "",
    toggle_enabled: false,
    show_more_label: "+more",
    show_less_label: "-less",
    read_more_label: "",
    truncation_symbol: "",
    shortcode_action: "",
    style: {},
    condition: {},
  };

  // variation content
  dominator_ui.initial_data.element_variation_content = {
    limit_by: "",
    limit: "",
    line_clamp: "",
    toggle_enabled: false,
    show_more_label: "+more",
    show_less_label: "-less",
    read_more_label: "",
    truncation_symbol: "",
    shortcode_action: "",
    style: {},
    condition: {},
  };

  // excerpt
  dominator_ui.initial_data.element_excerpt = {
    limit_by: "",
    limit: "",
    line_clamp: "",
    toggle_enabled: false,
    show_more_label: "+more",
    show_less_label: "-less",
    read_more_label: "",
    truncation_symbol: "",
    style: {},
    condition: {},
  };

  // short description
  dominator_ui.initial_data.element_short_description = {
    limit_by: "",
    limit: "",
    line_clamp: "",
    generate: true,
    toggle_enabled: false,
    show_more_label: "+more",
    show_less_label: "-less",
    read_more_label: "",
    truncation_symbol: "",
    style: {},
    condition: {},
  };

  // author
  dominator_ui.initial_data.element_author = {
    link: "",
    style: {},
    condition: {},
  };

  // position number
  dominator_ui.initial_data.element_position_number = {
    template: "{n}",
    min_digits: 2,
    style: {},
    condition: {},
  };

  // cart quantity
  dominator_ui.initial_data.element_cart_quantity = {
    template: "({n})",
    empty_template: "",
    style: {},
    condition: {},
  };

  // height
  dominator_ui.initial_data.element_height = {
    template: "{n} cm",
    empty_template: "",
    style: {},
    condition: {},
  };

  // width
  dominator_ui.initial_data.element_width = {
    template: "{n} cm",
    empty_template: "",
    style: {},
    condition: {},
  };

  // length
  dominator_ui.initial_data.element_length = {
    template: "{n} cm",
    empty_template: "",
    style: {},
    condition: {},
  };

  // weight
  dominator_ui.initial_data.element_weight = {
    template: "{n} kg",
    empty_template: "",
    style: {},
    condition: {},
  };

  // total
  dominator_ui.initial_data.element_total = {
    include_total_in_cart: "",
    output_template: "{n}",
    no_output_template: "",
    variable_switch: true,
    style: {},
    condition: {},
  };

  // stick separator
  dominator_ui.initial_data.element_stick_separator = {
    hide_last: true,
    hide_first: true,
    style: {},
    condition: {},
  };

  dominator_ui.initial_data.element_stick_separator__nav = {
    html_class: "",
    style: {},
  };

  // line separator
  dominator_ui.initial_data.element_line_separator = {
    hide_last: false,
    hide_first: false,
    html_class: "",
    style: {},
  };

  // text
  dominator_ui.initial_data.element_text = {
    text: "",
    style: {},
  };

  // text__col
  dominator_ui.initial_data.element_text__col = {
    text: "",
    style: {},
    condition: {},
  };

  // html
  dominator_ui.initial_data.element_html = {
    html: "",
    style: {},
  };

  // html__col
  dominator_ui.initial_data.element_html__col = {
    html: "",
    style: {},
    condition: {},
  };

  // select__variation
  dominator_ui.initial_data.element_select__variation = {
    type: "radio",
    style: {},
    condition: {},
  };

  // select__variation
  dominator_ui.initial_data.element_select__variation = {
    type: "radio",
    style: {},
    condition: {},
  };

  // price__variation
  dominator_ui.initial_data.element_price__variation = {
    style: {},
    condition: {},
  };

  // price__variation
  dominator_ui.initial_data.element_quantity = {
    condition: {},
    display_type: "input",
    controls: "browser",
    qty_label: "Qty: ",
    max_qty: 10,
    initial_value: "min",
    qty_warning: "Max: [max]",
    min_qty_warning: "Min: [min]",
    qty_step_warning: "Step: [step]",
    return_to_initial: true,
    style: {},
    condition: {},
  };

  // property list
  // multi property grid
  dominator_ui.initial_data.element_multi_property_grid =
    dominator_ui.initial_data.element_property_list = {
      layout: "row",
      show_more_label: "Show more",
      show_less_label: "Show less",
      rows: [
        {
          property_name: [{ style: {}, elements: [], type: "row" }],
          property_value: [{ style: {}, elements: [], type: "row" }],
          condition: { action: "show", product_type: [] },
        },
      ],
      initial_reveal: 6,
      label_above_value_enabled: true,
      row_layout_name_value_separator_character: ":",
      column_layout_name_value_separator_character: ":",
      column_row_separator: false,
      column_separator: true,
      justified_layout_name_value_separator_character: "",
      table_layout_name_value_separator_character: "",
      column_columns: 1,
      max_properties: "",

      row_hide_property_names: false,

      grid_columns: 2,
      table_columns: 1,
      justified_columns: 1,

      disable_wrapping: false,

      column_full_width: true,
      grid_full_width: true,
      justified_full_width: true,
      table_full_width: true,

      bar_border_and_padding: true,
      bar_only_border_top_and_bottom: false,

      grid_border_and_padding: false,
      grid_only_border_top_and_bottom: false,

      row_border_and_padding: false,
      row_only_border_top_and_bottom: false,

      column_border_and_padding: false,
      column_only_border_top_and_bottom: false,

      justified_border_and_padding: true,
      justified_only_border_top_and_bottom: false,

      style: {},
      condition: {},
    };

  // attribute
  dominator_ui.initial_data.element_attribute = {
    attribute_criteria: "all",
    attribute_type: "global",
    attribute_name: "",
    number_of_attributes: "single",
    max_attributes: "",
    exclude_variation_attributes: false,
    attributes: [],
    custom_attribute_name: "",
    click_action: "",
    separator: " ⋅ ",
    display_as_chips: false,
    empty_relabel: false,
    property_label_icon_source: "included",
    relabels: [],
    click_action: "",
    condition: {},
    property_list_options: {
      ...dominator_ui.initial_data.element_property_list,
      layout: "row",
    },
  };

  // attribute single
  dominator_ui.initial_data.element_attribute__single = {
    ...dominator_ui.initial_data.element_attribute,
    number_of_attributes: "single",
    property_list_options: null,
  };

  // property list row
  dominator_ui.initial_data.property_list_row = {
    property_name: false,
    property_value: false,
    condition: {
      action: "show",
    },
    style: {},
  };

  // dimensions
  dominator_ui.initial_data.element_dimensions = {
    variable_switch: true,
    condition: {},
    style: {},
  };

  // on sale
  dominator_ui.initial_data.element_on_sale = {
    template: [
      {
        style: [],
        elements: [
          { type: "text", style: { "[id]": {} }, text: "-[percent_diff]%" },
        ],
        type: "row",
      },
    ],
    style: { "[id]": {} },
    variable_switch: false,
    condition: {},
  };

  // availability
  dominator_ui.initial_data.element_availability = {
    property_label_icon_source: "included",
    click_action: "",
    out_of_stock_message: "Out of stock",
    single_stock_message: "Only 1 left",
    on_backorder_message: "On backorder",
    on_backorder_managed_message: "[stock] left (can backorder)",
    low_stock_threshold: 3,
    low_stock_message: "Only [stock] left",
    in_stock_message: "In stock",
    in_stock_managed_message: "[stock] in stock",
    variable_switch: true,
    _pro_required: true,
    style: {},
    condition: {},
  };

  // dominator_ui.initial_data.element_availability = {
  //   out_of_stock_message: ":x: Out of stock",
  //   single_stock_message: ":zap: Only 1 left",
  //   on_backorder_message: ":check: On backorder",
  //   on_backorder_managed_message: ":check: [stock] left (can backorder)",
  //   low_stock_threshold: 3,
  //   low_stock_message: ":zap: Only [stock] left",
  //   in_stock_message: ":check: In stock",
  //   in_stock_managed_message: ":check: [stock] in stock",
  //   variable_switch: true,
  //   style: {},
  //   condition: {},
  // };

  // compare
  dominator_ui.initial_data.element_compare = {
    style: {},
    condition: {},
  };

  // request quote button
  dominator_ui.initial_data.element_request_quote_button = {
    label_text: "Add to quote",
    label_icon: "file-text",
    style: {},
    condition: {},
  };

  // quick view
  dominator_ui.initial_data.element_quick_view = {
    style: {},
    condition: {},
  };

  // stock
  dominator_ui.initial_data.element_stock = {
    range_labels: "",
    property_label_icon_source: "included",
    click_action: "",
    style: {},
    condition: {},
    variable_switch: true,
  };

  // product_id
  dominator_ui.initial_data.element_product_id = {
    variable_switch: true,
    style: {},
    condition: {},
  };

  // price
  dominator_ui.initial_data.element_price = {
    sale_template: [
      {
        style: {},
        elements: [
          { type: "sale_price", style: { ".wcpt-product-on-sale [id]": {} } },
          {
            type: "regular_price",
            style: { ".wcpt-product-on-sale [id]": {} },
          },
        ],
      },
    ],

    template: [
      {
        style: {},
        elements: [
          {
            type: "regular_price",
            style: { ".wcpt-product-on-sale [id]": {} },
          },
        ],
      },
    ],

    variable_template: [
      {
        style: [],
        elements: [
          { type: "lowest_price", style: { "[id]": {} } },
          {
            type: "text",
            style: { "[id]": { "margin-right": "6px" } },
            text: "-",
          },
          { type: "highest_price", style: { "[id]": {} } },
        ],
      },
    ],
    style: { "[id]": {} },
    type: "price",

    style: {},
    condition: {},
  };

  // product image
  dominator_ui.initial_data.element_product_image = {
    size: "",
    placeholder_enabled: true,
    click_action: "product_page",
    zoom_trigger: "",
    zoom_scale: "2.0",
    custom_zoom_scale: "1.75",
    icon_when: "always",
    lightbox_color_theme: "",
    include_gallery: true,
    product_labels: "",
    style: {
      "[id]": {},
      "[id] > .wcpt-lightbox-icon": {},
    },
    condition: {},
  };

  // gallery
  dominator_ui.initial_data.element_gallery = {
    max_images: 3,
    see_more_label: "+{n} more",
    include_featured: false,
    lightbox_color_theme: "",
    style: {},
    condition: {},
  };

  // icon
  dominator_ui.initial_data.element_icon = {
    name: "",
    icon_source: "included",
    custom_icon: "",
    style: {},
  };

  // icon__col
  dominator_ui.initial_data.element_icon__col = {
    name: "",
    icon_source: "included",
    custom_icon: "",
    style: {},
    condition: {},
  };

  // button
  dominator_ui.initial_data.element_button = {
    label: "Buy here",
    target: "_self",
    custom_field: "",
    link: "product_link",
    custom_field_empty_relabel: false,
    use_default_template: false,
    condition: {},
  };

  // cart button (legacy — existing tables)
  dominator_ui.initial_data.element_cart_button = {
    label_text: "Add to cart",
    label_icon: "shopping-cart",
    link: "cart_ajax",
    condition: {},
  };

  // add to cart button
  dominator_ui.initial_data.element_add_to_cart_button = {
    label_text: "Add to cart",
    label_icon: "shopping-cart",
    link: "cart_ajax",
    condition: {},
  };

  // download button
  dominator_ui.initial_data.element_download_button = {
    label_text: "Download",
    label_icon: "download",
    link: "custom_field",
    custom_field: "",
    custom_field_empty_relabel: false,
    mask_link: false,
    condition: {},
  };

  // link button
  dominator_ui.initial_data.element_link_button = {
    label_text: "More info",
    label_icon: "file-text",
    link: "product_link",
    target: "_self",
    custom_field: "",
    condition: {},
  };

  // select variation
  dominator_ui.initial_data.element_select_variation = {
    display_type: "attribute_dropdowns",

    // naming rules
    hide_attributes: true,
    attribute_term_separator: ": ",
    attribute_separator: ", ",

    //radio_single
    variation_name: "",
    template: [
      {
        style: {},
        elements: [
          {
            type: "select__variation",
            style: {},
            condition: [],
            html_class: "",
          },
          {
            text: "[variation_name]: ",
            style: {},
            condition: [],
            type: "text",
          },
          {
            style: {},
            condition: [],
            type: "price__variation",
            html_class: "",
          },
        ],
        type: "row",
      },
    ],
    attribute_terms: [{ taxonomy: "", term: "" }],
    not_exist_template: false,
    out_of_stock_template: false,
    non_variable_template: false,

    style: {
      "[id] > .wcpt-select-variation-dropdown": {},
      "[id].wcpt-select-varaition-radio-multiple-wrapper": {},
      "[id] .wcpt-variation-attribute-dropdown-wrapper select": {},
    },
    condition: {},
  };

  // cart form
  dominator_ui.initial_data.element_cart_form = {
    visible_elements: [
      "quantity",
      "button",
      "availability",
      "variation_description",
      "variation_price",
      "variation_attributes",
    ],
    style: {},
    condition: {},
  };

  // shortcode
  dominator_ui.initial_data.element_shortcode = {
    shortcode: "",
    style: {},
    condition: {},
  };

  // custom template
  dominator_ui.initial_data.element_custom_template = {
    template_name: "",
    style: {},
    condition: {},
    _pro_required: true,
  };

  // product link
  dominator_ui.initial_data.element_product_link = {
    suffix: "",
    template: "View details",
    target: "_self",
    suffix: "",
    condition: {},
    style: {},
  };

  // apply / reset
  dominator_ui.initial_data.element_apply_reset = {
    apply_label: "Apply",
    reset_label: "Reset",
    apply_plain_text: false,
    reset_plain_text: false,
    style: {},
  };

  // rating
  dominator_ui.initial_data.element_rating = {
    template: [
      {
        style: [],
        elements: [
          {
            type: "rating_number",
            style: { "[id]": {} },
            trim_decimal: true,
            decimals: true,
            dec_point: ".",
          },
          {
            type: "rating_stars",
            style: { "[id]": {}, "[id] i:after": {}, "[id] i:before": {} },
          },
          { type: "review_count", style: {}, brackets: true },
        ],
        type: "row",
      },
    ],
    type: "rating",
    style: { "[id]": {} },
    not_rated: "",
    rating_source: "woocommerce",
    condition: {},
  };

  // sorting
  dominator_ui.initial_data.element_sorting =
    dominator_ui.initial_data.element_sorting_icons = {
      orderby: "title",
      meta_key: "",
    };

  // media_image
  dominator_ui.initial_data.element_media_image = {
    url: "",
    media_id: "",
    use_external_source: false,
    external_source: "",
  };

  // media_image__col
  dominator_ui.initial_data.element_media_image__col = {
    url: "",
    media_id: "",
    use_external_source: false,
    external_source: "",
    condition: {},
    style: {},
  };

  // Columns
  dominator_ui.initial_data.column_settings = {
    name: "",
    type: false,
    heading: {
      content: null,
      style: {},
      sorting: {
        enabled: false,
        orderby: "title",
        meta_key: "",
        style: {},
      },
      tooltip: {
        enabled: false,
        label: [
          {
            style: {},
            condition: {},
            elements: [{ type: "icon", style: {}, name: "help-circle" }],
            type: "row",
          },
        ],
        content: "This content will appear when the tooltip label is hovered.",
        hover_permitted: true,
        trigger: "hover",
        style: {},
        condition: {},
      },
    },
    cell: {
      template: null,
      style: {},
    },
  };

  dominator_ui.initial_data.columns = {
    laptop: [dominator_ui.initial_data.column_settings],
    tablet: [],
    phone: [],
  };

  // Navigation

  // conditions
  dominator_ui.panel_conditions.cf_show_all_label = function ($elm, data) {
    // parent $elm

    if (
      // if 'exact match' comparison is selected && single option enabled
      (data.compare == "IN" && data.single) ||
      // or if 'within range' comparison match is selected
      data.compare == "BETWEEN"
    ) {
      return true;
    } else {
      return false;
    }
  };

  var wcpt_grid_combobox_filter_types = {
    sort_by: true,
    results_per_page: true,
    category_filter: true,
    price_filter: true,
    tags_filter: true,
    attribute_filter: true,
    custom_field_filter: true,
    taxonomy_filter: true,
    brand_filter: true,
    availability_filter: true,
    on_sale_filter: true,
    rating_filter: true,
    date_picker_filter: true,
  };

  function wcpt_row_uses_grid_combobox(row) {
    if (!row || row.ratio !== "filter_grid") {
      return false;
    }
    return (
      row.grid_combobox === true ||
      row.grid_combobox === 1 ||
      row.grid_combobox === "1" ||
      row.grid_combobox === "true"
    );
  }

  function wcpt_row_uses_grid_box(row) {
    if (!row) {
      return false;
    }
    return (
      row.grid_box === true ||
      row.grid_box === 1 ||
      row.grid_box === "1" ||
      row.grid_box === "true"
    );
  }

  function wcpt_set_grid_box_style(row, enabled) {
    if (
      !row.style ||
      typeof row.style !== "object" ||
      Array.isArray(row.style)
    ) {
      row.style = {};
    }
    if (!row.style["[id]"] || typeof row.style["[id]"] !== "object") {
      row.style["[id]"] = {};
    }
    var props = row.style["[id]"];
    if (enabled) {
      props["background-color"] = "rgba(0, 0, 0, 0.03)";
      props["padding-top"] = "12px";
      props["padding-right"] = "15px";
      props["padding-bottom"] = "15px";
      props["padding-left"] = "15px";
      return;
    }
    [
      "background-color",
      "padding-top",
      "padding-right",
      "padding-bottom",
      "padding-left",
    ].forEach(function (key) {
      delete props[key];
    });
  }

  function wcpt_toggle_grid_box_style_fields($lightbox, row) {
    var ratio = row && row.ratio ? row.ratio : "",
      hide = ratio === "filter_grid" && !wcpt_row_uses_grid_box(row),
      twoCols =
        ratio === "flex_justified_2_columns" ||
        ratio === "70-30" ||
        ratio === "50-50" ||
        ratio === "30-70";
    $lightbox
      .find(".wcpt-nav-row-style-background, .wcpt-nav-row-style-padding")
      .toggle(!hide);
    $lightbox.find(".wcpt-nav-row-style-vertical-align").toggle(twoCols);
  }

  function wcpt_search_heading_is_empty(heading) {
    if (!heading) {
      return true;
    }
    if (typeof heading === "string") {
      return !heading.trim();
    }
    if (!Array.isArray(heading)) {
      return false;
    }
    if (!heading.length) {
      return true;
    }
    var has_text = false;
    heading.forEach(function (row) {
      var elements = row && Array.isArray(row.elements) ? row.elements : [];
      elements.forEach(function (element) {
        if (!element) {
          return;
        }
        var text = element.text || element.html || "";
        if (String(text).trim()) {
          has_text = true;
        }
      });
    });
    return !has_text;
  }

  var wcpt_grid_default_heading_labels = {
    search: "Search",
    sort_by: "Sort by",
    results_per_page: "Results per page",
    category_filter: "Category",
    price_filter: "Price range",
    tags_filter: "Product tags",
    attribute_filter: "[attribute]",
    custom_field_filter: "Custom field",
    taxonomy_filter: "[taxonomy]",
    brand_filter: "Brand",
    availability_filter: "Availability",
    on_sale_filter: "On Sale",
    rating_filter: "Rating",
    date_picker_filter: "Date picker",
    range_filter: "Range",
  };

  var wcpt_grid_string_heading_types = {
    sort_by: true,
    results_per_page: true,
  };

  function wcpt_default_block_heading(text) {
    if (
      dominator_ui.create_block_editor_row &&
      dominator_ui.create_element_from_seed
    ) {
      return [
        dominator_ui.create_block_editor_row([
          dominator_ui.create_element_from_seed("text", { text: text }),
        ]),
      ];
    }
    return [
      {
        type: "row",
        style: {},
        html_class: "",
        elements: [{ type: "text", style: {}, text: text }],
      },
    ];
  }

  function wcpt_grid_heading_text(element) {
    if (
      element.type === "custom_field_filter" &&
      element.field_name &&
      String(element.field_name).trim()
    ) {
      return String(element.field_name).trim();
    }
    if (element.type === "range_filter") {
      if (element.source === "price") {
        return "Price";
      }
      if (element.source === "attribute" && element.attribute_name) {
        var label = element.attribute_name;
        if (typeof window.wcpt_attributes == "object") {
          $.each(window.wcpt_attributes, function (key, val) {
            if (
              val.attribute_name == element.attribute_name &&
              val.attribute_label
            ) {
              label = val.attribute_label;
            }
          });
        }
        return label;
      }
      if (element.field_name && String(element.field_name).trim()) {
        return String(element.field_name).trim();
      }
    }
    return wcpt_grid_default_heading_labels[element.type] || "";
  }

  function wcpt_apply_default_grid_heading(element) {
    if (!wcpt_search_heading_is_empty(element.heading)) {
      return false;
    }
    var text = wcpt_grid_heading_text(element);
    if (!text) {
      return false;
    }
    element.heading = wcpt_grid_string_heading_types[element.type]
      ? text
      : wcpt_default_block_heading(text);
    return true;
  }

  function wcpt_grid_open_menu_on(row) {
    if (
      !row ||
      typeof row.grid_open_menu_on === "undefined" ||
      row.grid_open_menu_on === null
    ) {
      return "click";
    }
    var value = row.grid_open_menu_on;
    if (
      value === false ||
      value === 0 ||
      value === "0" ||
      value === "false" ||
      value === "hover" ||
      value === "off" ||
      value === "no"
    ) {
      return "hover";
    }
    return "click";
  }

  function wcpt_apply_grid_combobox_element(element, navRow) {
    if (!element || !element.type) {
      return false;
    }
    var changed = false;
    if (wcpt_grid_combobox_filter_types[element.type]) {
      if (element.display_type !== "combobox") {
        element.display_type = "combobox";
        changed = true;
      }
      var openOn = wcpt_grid_open_menu_on(navRow);
      if (element.open_menu_on !== openOn) {
        element.open_menu_on = openOn;
        changed = true;
      }
      if (wcpt_apply_default_grid_heading(element)) {
        changed = true;
      }
    }
    if (element.type === "search") {
      if (!element.heading_separate_line) {
        element.heading_separate_line = true;
        changed = true;
      }
      if (wcpt_apply_default_grid_heading(element)) {
        changed = true;
      }
    }
    return changed;
  }

  function wcpt_apply_grid_combobox_template(template, navRow) {
    if (!Array.isArray(template)) {
      return;
    }
    template.forEach(function (blockRow) {
      if (!blockRow || !Array.isArray(blockRow.elements)) {
        return;
      }
      blockRow.elements.forEach(function (element) {
        wcpt_apply_grid_combobox_element(element, navRow);
      });
    });
  }

  function wcpt_apply_grid_combobox_to_nav_row($row) {
    var navRow = $row.data("wcpt-data");
    $row.find("[wcpt-block-editor]").each(function () {
      var editor = $(this).data("wcpt_block_editor");
      var template =
        editor && editor.model ? editor.model.data : $(this).data("wcpt-data");
      wcpt_apply_grid_combobox_template(template, navRow);
    });
  }

  window.wcpt_row_uses_grid_combobox = wcpt_row_uses_grid_combobox;
  window.wcpt_apply_grid_combobox_element = wcpt_apply_grid_combobox_element;

  $("body").on(
    "change",
    '.wcpt-nav-editor-row [wcpt-model-key="grid_combobox"], .wcpt-nav-editor-row [wcpt-model-key="grid_open_menu_on"], .wcpt-nav-editor-row [wcpt-model-key="grid_box"]',
    function () {
      var $row = $(this).closest(".wcpt-nav-editor-row"),
        rowData = $row.data("wcpt-data") || {};
      if ($(this).attr("wcpt-model-key") === "grid_box") {
        wcpt_set_grid_box_style(rowData, wcpt_row_uses_grid_box(rowData));
        $row.data("wcpt-data", rowData);
        dominator_ui.controllers.nav_header_row($row, rowData, {});
      }
      if (wcpt_row_uses_grid_combobox(rowData)) {
        wcpt_apply_grid_combobox_to_nav_row($row);
      }
    },
  );

  // nav controller
  dominator_ui.controllers.nav_header_row = function ($elm, data, e) {
    if (typeof data.ratio == "undefined") {
      data.ratio = "100-0";
    }

    if (
      typeof data.grid_open_menu_on === "undefined" ||
      data.grid_open_menu_on === null ||
      data.grid_open_menu_on === "click"
    ) {
      data.grid_open_menu_on = true;
    } else if (
      data.grid_open_menu_on === "hover" ||
      data.grid_open_menu_on === "false" ||
      data.grid_open_menu_on === false
    ) {
      data.grid_open_menu_on = false;
    }
    $elm
      .find('[wcpt-model-key="grid_open_menu_on"]')
      .prop("checked", data.grid_open_menu_on === true);

    if (!data.id) {
      data.id = Date.now() + Math.round(Math.random() * 1000);
    }

    if (typeof data.style == "undefined") {
      data.style = {};
    }

    $elm.removeClass(
      "wcpt-ratio-100-0 wcpt-ratio-70-30 wcpt-ratio-50-50 wcpt-ratio-30-70 wcpt-ratio-0-100 wcpt-ratio-flex_justified wcpt-ratio-flex_justified_2_columns wcpt-ratio-filter_grid wcpt-ratio-100-0-center-aligned",
    );
    $elm.addClass("wcpt-ratio-" + data.ratio);

    // blue indicator when this row has style / HTML class settings
    var $style_trigger = $elm.find(".wcpt-nav-header-row-style-trigger"),
      active_prop_count = 0;

    if (data.style) {
      $.each(data.style, function (selector, props) {
        if (!props || typeof props !== "object") {
          return;
        }
        $.each(props, function (prop, value) {
          if (value) {
            active_prop_count++;
          }
        });
      });
    }

    if (data.html_class) {
      active_prop_count++;
    }

    if (data.vertical_align) {
      active_prop_count++;
    }

    $style_trigger.find(".wcpt-editor-active-props-count").remove();
    if (active_prop_count) {
      var title =
        active_prop_count === 1
          ? "There is 1 active option"
          : "There are " + active_prop_count + " active options";
      $style_trigger.append(
        '<span class="wcpt-editor-active-props-count" title="' +
          title +
          '"></span>',
      );
    }

    if (!e) {
      $elm
        .off("click.wcptNavRowStyle")
        .on(
          "click.wcptNavRowStyle",
          ".wcpt-nav-header-row-style-trigger",
          function (clickEvent) {
            clickEvent.preventDefault();
            clickEvent.stopPropagation();

            var rowData = $.extend(true, {}, $elm.data("wcpt-data") || data);

            if (!rowData.id) {
              rowData.id = Date.now() + Math.round(Math.random() * 1000);
            }

            if (!rowData.style) {
              rowData.style = {};
            }

            var $lightbox = WCPT_Block_Editor.View.lightbox({
              partial: "nav_header_row_style",
              attr: {},
            });

            dominator_ui.init($lightbox, rowData);
            wcpt_toggle_grid_box_style_fields($lightbox, rowData);

            $lightbox.on("change", function () {
              var updated = $lightbox.data("wcpt-data") || {},
                current = $elm.data("wcpt-data") || data;

              current.style = updated.style || {};
              current.html_class = updated.html_class || "";
              current.vertical_align = updated.vertical_align || "";
              current.id = updated.id || current.id;

              $elm.data("wcpt-data", current).trigger("change");
            });
          },
        );
    }

    if (wcpt_row_uses_grid_combobox(data)) {
      wcpt_apply_grid_combobox_to_nav_row($elm);
    }
  };

  // nav initial data
  dominator_ui.initial_data.nav_header_row = {
    columns_enabled: "left-right",
    ratio: "100-0",
    grid_columns: "3",
    grid_gap: "10px",
    grid_combobox: false,
    grid_open_menu_on: true,
    grid_box: false,
    style: {},
    html_class: "",
    columns: {
      left: { template: false },
      center: { template: false },
      right: { template: false },
    },
  };

  dominator_ui.initial_data.navigation = {
    laptop: {
      header: {
        rows: [dominator_ui.initial_data.nav_header_row],
      },
      left_sidebar: [],
    },
    tablet: false,
    phone: false,
  };

  dominator_ui.initial_data.element_price_filter = {
    accordion_always_open: true,
    heading: "Price range",
    heading_format__op_selected: "only_heading",
    style: {},
    show_all_label: "Any price",
    single: true,
    range_options: [
      {
        label: "Upto $50",
        min: "0",
        max: "50",
      },
      {
        label: "$51 - $100",
        min: "51",
        max: "100",
      },
      {
        label: "Over $100",
        min: "100",
        max: "",
      },
    ],
  };

  dominator_ui.initial_data.price_range_row_2 = {
    label: "$100 - $200",
    min: "100",
    max: "200",
  };

  dominator_ui.initial_data.element_range_filter = {
    accordion_always_open: true,
    heading: false,
    heading_format__op_selected: "only_heading",
    display_type: "dropdown",
    source: "custom_field",
    field_name: "",
    attribute_name: "",
    range_options: [],
    show_all_label: "Any",
    single: true,
    range_slider_enabled: true,
    min: "",
    max: "",
    step: "",
    style: {},
  };

  dominator_ui.initial_data.range_filter_option = {
    label: "[min] - [max]",
    min: "",
    max: "",
  };

  dominator_ui.initial_data.element_rating_filter = {
    accordion_always_open: true,
    heading: "Rating",
    heading_format__op_selected: "only_heading",
    style: {},
    show_all_label: "Show all",
    rating_options: [
      {
        label: "",
        value: "5",
        enabled: false,
      },
      {
        label: "& Up",
        value: "4+",
        enabled: true,
      },
      {
        label: "& Up",
        value: "3+",
        enabled: true,
      },
      {
        label: "& Up",
        value: "2+",
        enabled: true,
      },
      {
        label: "& Up",
        value: "1+",
        enabled: true,
      },
    ],
  };

  dominator_ui.initial_data.rating_filter_row = {
    label: "& Up",
    value: "1+",
  };

  // Shared defaults for nav filter option layout (columns / buttons)
  [
    "element_custom_field_filter",
    "element_date_picker_filter",
    "element_attribute_filter",
    "element_taxonomy_filter",
    "element_brand_filter",
    "element_tags_filter",
    "element_availability_filter",
    "element_on_sale_filter",
    "element_category_filter",
    "element_sort_by",
    "element_results_per_page",
    "element_price_filter",
    "element_rating_filter",
    "element_range_filter",
  ].forEach(function (key) {
    if (dominator_ui.initial_data[key]) {
      $.extend(dominator_ui.initial_data[key], {
        option_columns: "1",
        hide_option_input: false,
        combobox_placeholder: "",
        open_menu_on: "hover",
        // New filters may use row/combobox in the sidebar; older tables
        // without this flag keep forcing row → accordion dropdown.
        sidebar_display: true,
      });
    }
  });

  // Opt into sidebar display types when the user changes Display type while
  // the filter is in the left sidebar (covers older filters lacking the flag).
  $("body").on("change", 'select[wcpt-model-key="display_type"]', function () {
    var $select = $(this),
      $parent = $select.data("wcpt-parent");
    if (!$parent || !$parent.length) {
      return;
    }
    var parent_data = $parent.data("wcpt-data");
    if (!parent_data || parent_data.position !== "left_sidebar") {
      return;
    }
    parent_data.sidebar_display = true;
    $parent.data("wcpt-data", parent_data);
  });

  dominator_ui.initial_data.element_filter_modal = {
    label: [
      {
        style: {},
        elements: [
          { type: "icon", style: {}, name: "filter" },
          { type: "text", style: {}, text: "Filter" },
        ],
        type: "row",
      },
    ],
    display_mode: "global",
    style: {},
  };

  dominator_ui.initial_data.element_sort_modal = {
    label: [
      {
        style: {},
        elements: [
          { type: "icon", style: {}, name: "arrows-up-down" },
          { type: "text", style: {}, text: "Sort" },
        ],
        type: "row",
      },
    ],
    style: {},
  };

  dominator_ui.initial_data.element_reveal_sidebar = {
    label: [
      {
        style: {},
        elements: [
          { type: "icon", style: {}, name: "menu" },
          { type: "text", style: {}, text: "Show Filters" },
        ],
        type: "row",
      },
    ],
    style: {},
  };

  dominator_ui.initial_data.archive_override_rule = {
    category: [],
    attribute: [],
    tag: [],
    table_id: "",
  };

  // clear filter
  dominator_ui.initial_data.element_clear_filters = {
    reset_label: "Reset filters",
    border_and_padding: true,
    applied_filters_label: "",
    filter_display: "buttons",
  };

  // clear filter responsive
  dominator_ui.initial_data.element_clear_filters__responsive = {
    reset_label: "Reset filters",
    applied_filters_label: "",
    filter_display: "buttons",
  };

  dominator_ui.get_element_seed_key = function (type) {
    return "element_" + type;
  };

  // Seeds like price / select_variation nest block-editor rows without ids.
  // refresh_ids only rewrites existing ids — this fills missing ones first.
  dominator_ui.ensure_nested_ids = function (node) {
    if (!node || typeof node !== "object") {
      return node;
    }

    if (!window.wcpt_timestamp) {
      window.wcpt_timestamp = Date.now();
    }

    if (Array.isArray(node)) {
      for (var i = 0; i < node.length; i++) {
        dominator_ui.ensure_nested_ids(node[i]);
      }
      return node;
    }

    // Block-editor row: { elements: [...] }
    if (Array.isArray(node.elements)) {
      if (!node.id) {
        node.id = window.wcpt_timestamp++;
      }
      if (!node.type) {
        node.type = "row";
      }
      for (var j = 0; j < node.elements.length; j++) {
        var el = node.elements[j];
        if (el && typeof el === "object") {
          if (!el.id) {
            el.id = window.wcpt_timestamp++;
          }
          dominator_ui.ensure_nested_ids(el);
        }
      }
    }

    // Walk nested template / label / etc. props to find more rows
    for (var key in node) {
      if (!Object.prototype.hasOwnProperty.call(node, key)) {
        continue;
      }
      if (key === "elements") {
        continue;
      }
      var val = node[key];
      if (val && typeof val === "object") {
        dominator_ui.ensure_nested_ids(val);
      }
    }

    return node;
  };

  dominator_ui.create_element_from_seed = function (type, overrides) {
    var key = dominator_ui.get_element_seed_key(type);
    var seed = dominator_ui.initial_data[key];

    if (!seed) {
      console.warn("[wcpt] Missing element seed:", key);
      seed = { style: {}, condition: {} };
    }

    var element = $.extend(true, {}, seed, overrides || {});
    element.type = type;

    // Only newly created filters get this. Leave it off initial_data so opening
    // an existing filter does not fill the flag in and turn the limit on.
    if (
      {
        category_filter: true,
        attribute_filter: true,
        tags_filter: true,
        taxonomy_filter: true,
        brand_filter: true,
        custom_field_filter: true,
      }[type] &&
      typeof element.show_more_enabled === "undefined"
    ) {
      element.show_more_enabled = true;
      element.show_more_count = "7";
      element.show_more_label = "+ Show more";
      element.show_less_label = "- Show less";
    }

    if (!window.wcpt_timestamp) window.wcpt_timestamp = Date.now();
    element.id = window.wcpt_timestamp++;

    dominator_ui.ensure_nested_ids(element);
    dominator_ui.refresh_ids(element);
    return element;
  };

  dominator_ui.create_block_editor_row = function (elements) {
    if (!window.wcpt_timestamp) window.wcpt_timestamp = Date.now();
    return {
      type: "row",
      style: {},
      condition: {},
      elements: elements || [],
      id: window.wcpt_timestamp++,
    };
  };

  function get_terms(taxonomy, limit_terms) {
    return new Promise((resolve, reject) => {
      var terms = terms_cache(taxonomy);
      if (!terms) {
        return get_terms_from_server(taxonomy, limit_terms).then(
          function (terms) {
            terms_cache(taxonomy, terms);
            resolve(terms);
          },
        );
      } else {
        resolve(terms);
        return terms;
      }
    });
  }

  function terms_cache(taxonomy, terms) {
    if (!window.wcpt_terms_cache) {
      window.wcpt_terms_cache = {};
    }
    if (terms) {
      // set
      window.wcpt_terms_cache[taxonomy] = terms;
      return;
    } else {
      // get
      if (typeof window.wcpt_terms_cache[taxonomy] == "undefined") {
        return false;
      }
      return window.wcpt_terms_cache[taxonomy];
    }
  }

  function get_terms_from_server(taxonomy, limit_terms) {
    return new Promise((resolve, reject) => {
      var ajax_data = {
          action: "wcpt_get_terms",
          taxonomy: taxonomy,
          limit_terms: limit_terms,
        },
        terms = [];

      $.post(ajaxurl, ajax_data, function (terms) {
        resolve(terms);
        return terms;
      });
    });
  }

  function verify_terms(current_terms, taxonomy, limit_terms) {
    return new Promise((resolve, reject) => {
      get_terms(taxonomy, limit_terms).then(function (terms) {
        var modified = false;

        // ensure all terms are included in current terms
        for (var i = 0; i < terms.length; i++) {
          var included = false;
          for (var ii = 0; ii < current_terms.length; ii++) {
            if (current_terms[ii].term == terms[i].term) {
              included = true;
            }
          }

          if (!included) {
            current_terms.push($.extend({}, terms[i]));
            modified = true;
          }
        }

        // ensure no current terms are from outside of terms
        var remove = [];
        for (var i = 0; i < current_terms.length; i++) {
          var included = false;
          for (var ii = 0; ii < terms.length; ii++) {
            if (current_terms[i].term == terms[ii].term) {
              included = true;
            }
          }

          if (!included) {
            remove.push(i);
            modified = true;
          }
        }

        if (remove.length) {
          for (var i = 0; i < remove.length; i++) {
            current_terms.splice(remove[i], 1);
          }
        }

        if (modified) {
          resolve(current_terms);
        } else {
          resolve(false);
        }

        return terms;
      });
    });
  }
});

// select icon
function wcptRenderIconTemplate(icon) {
  const $ = jQuery;
  if (!icon.id) {
    // no value selected; probably the placeholder/empty option
    return $(
      '<span><span class="wcpt-icon-name">' + icon.text + "</span></span>",
    );
  } else {
    var img =
      '<img class="wcpt-icon-rep" src="' +
      wcpt_icons_url +
      "/" +
      icon.id +
      '.svg">';
    var $icon = $(
      "<span>" +
        img +
        '<span class="wcpt-icon-name">' +
        icon.text +
        "</span>" +
        "</span>",
    );
    return $icon;
  }
}
