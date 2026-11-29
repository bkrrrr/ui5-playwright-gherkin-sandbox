Feature: Products
  A product table with search, an Add dialog
  and a confirmation before deleting.

  Background:
    Given I open the site "Products"

  Scenario: An added product is in the table, as entered
    When I press the button "Add"
    And I write "Tablet" into "Name" at the "dialog"
    And I select "Tablets" in "Category" at the "dialog"
    And I write "399" into "Price" at the "dialog"
    And I press "Save" at the "dialog"
    And I write "Tablet" into "Search"
    Then I should see 1 row
    And I should see rows
      | Name   | Category | Price | Status   | $highlight |
      | Tablet | Tablets  | 399   | In stock | Success    |

  Scenario: The name is required
    When I press the button "Add"
    And I press "Save" at the "dialog"
    Then I expect that "Name" at the "dialog" is "Error"
    And I should see a dialog

  Scenario: Nothing is deleted without asking
    When I press the button "Delete" in the row "Monitor"
    Then I should see the text "Delete \"Monitor\"?" at the "dialog"
    When I press "Delete" at the "dialog"
    Then I should see the text "Product \"Monitor\" deleted" at the "message toast"
    And I should not see the row "Monitor"

  Scenario: Search narrows the table, and its counter follows
    When I write "key" into "Search"
    Then I should see 1 row
    And I should see the text "Products (1)"

  Scenario: Sold-out products stand out
    Then I should see rows
      | Name     | Status   | $highlight |
      | Monitor  | Sold out | Error      |
      | Keyboard | In stock | Success    |

  Scenario: Phones show fewer columns
    Then I should see the columns
      | Desktop | Name | Category | Status | Price |
      | Phone   | Name | Price    |        |       |
