from django.urls import path

from apps.tenants.views import (
    CompanyAdministration,
    MemberAdministration,
    MembersAdministration,
)

urlpatterns = [
    path("company/", CompanyAdministration.as_view()),
    path("members/", MembersAdministration.as_view()),
    path("members/<uuid:member_id>/", MemberAdministration.as_view()),
]
