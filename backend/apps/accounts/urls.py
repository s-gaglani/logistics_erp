from django.urls import path

from apps.accounts import views

urlpatterns = [
    path("auth/csrf/", views.CsrfView.as_view()),
    path("auth/login/", views.LoginView.as_view()),
    path("auth/session/", views.SessionView.as_view()),
    path("auth/logout/", views.LogoutView.as_view()),
    path("auth/company/", views.SelectCompanyView.as_view()),
    path("company/", views.CompanyView.as_view()),
    path("workspaces/<slug:workspace>/", views.WorkspaceView.as_view()),
]
